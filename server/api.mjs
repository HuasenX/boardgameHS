import { games } from '../games/index.mjs'
import { encodeArchive } from './archive.mjs'
import { stamp, packet } from '../ui/room-sync.js'

const HOUR = 3_600_000
const ROOM_LIFETIME = 48 * HOUR
const SESSION_LIFETIME = 30 * 24 * HOUR
const ITERATIONS = 100_000 // Web Crypto PBKDF2 maximum on Workers
const encoder = new TextEncoder()
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
const secret = (length = 32) => hex(crypto.getRandomValues(new Uint8Array(length)))
const digest = async text => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text))))
const sql = (db, query, ...params) => db.prepare(query).bind(...params)
const changed = response => response.meta.changes > 0

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
function requireThat(condition, status, message) {
  if (!condition) throw new RequestError(status, message)
}

function json(data, status = 200, cookie) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin'
  }
  if (cookie) headers['Set-Cookie'] = cookie
  return Response.json(data, { status, headers })
}

// Every mutation requires a non-simple JSON request. We never grant CORS.
async function readBody(request) {
  const origin = request.headers.get('Origin')
  const site = request.headers.get('Sec-Fetch-Site')
  requireThat((!origin || origin === new URL(request.url).origin) &&
    (!site || site === 'same-origin' || site === 'none'), 403, '请从本站提交操作')
  requireThat(/^application\/json\s*(;|$)/i.test(request.headers.get('Content-Type') || ''),
    415, '请提交 JSON 数据')
  const reader = request.body?.getReader()
  requireThat(reader, 400, '请求内容为空')
  const decoder = new TextDecoder()
  let size = 0, content = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 8192) {
      await reader.cancel()
      throw new RequestError(413, '提交内容过长')
    }
    content += decoder.decode(value, { stream: true })
  }
  let body
  try {
    body = JSON.parse(content + decoder.decode())
  } catch {
    throw new RequestError(400, '请求格式错误')
  }
  requireThat(body && typeof body === 'object' && !Array.isArray(body), 400, '需要 JSON 对象')
  return body
}

function cookieName(request) {
  return new URL(request.url).protocol === 'https:' ? '__Host-bghs' : 'bghs'
}
function cookie(request, token) {
  const name = cookieName(request)
  const secure = name.startsWith('__Host-') ? '; Secure' : ''
  return name + '=' + token + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=' +
    (token ? SESSION_LIFETIME / 1000 : 0) + secure
}
function readToken(request) {
  const prefix = cookieName(request) + '='
  const token = (request.headers.get('Cookie') || '').split(';')
    .map(pair => pair.trim()).find(pair => pair.startsWith(prefix))?.slice(prefix.length)
  return /^[a-f0-9]{64}$/.test(token || '') ? token : null
}
async function currentUser(db, request) {
  const token = readToken(request)
  if (!token) return null
  return sql(db, `SELECT u.id, u.name FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.digest=? AND s.expires_at>?`, await digest(token), Date.now()).first()
}

async function deriveKey(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bytes = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations
  }, key, 256)
  return hex(new Uint8Array(bytes))
}
function equalHash(a,b) {
  let diff = 0
  for (let i = 0; i < 64; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// A single UPSERT reserves each attempt atomically, including simultaneous requests.
async function throttle(db, scope, identity, limit, duration) {
  const now = Date.now()
  const key = scope + ':' + await digest(identity)
  const attempt = await sql(db, `INSERT INTO rate_limits(bucket,attempts,expires_at) VALUES(?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET
      attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,
      expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END
    WHERE expires_at<=? OR attempts<?
    RETURNING attempts`, key, now+duration, now, now, now, limit).first()
  requireThat(attempt, 429, '请求过于频繁，请稍后重试')
}

async function authenticate(db, request, body, register) {
  const name = typeof body.name === 'string' ? body.name.normalize('NFKC').trim() : ''
  const key = name.toLowerCase()
  const password = body.password
  requireThat(/^[A-Za-z0-9_\p{Script=Han}-]{2,16}$/u.test(name), 400,
    '用户名需要 2–16 个汉字、英文字母、数字、下划线或短横线')
  requireThat(typeof password === 'string' && [...password].length >= 8 && [...password].length <= 72,
    400, '密码长度需为 8–72 个字符')
  const ip = request.headers.get('CF-Connecting-IP') || 'local'
  await throttle(db, 'auth', ip, 45, 5 * 60_000)
  if (!register) await throttle(db, 'login', ip + '/' + key, 12, 5 * 60_000)
  let user
  const now = Date.now()
  if (register) {
    const salt = secret(16)
    const hash = await deriveKey(password, salt, ITERATIONS)
    user = await sql(db, `INSERT INTO users(name,name_key,salt,password_hash,iterations,created_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(name_key) DO NOTHING RETURNING id,name`,
      name, key, salt, hash, ITERATIONS, now).first()
    requireThat(user, 409, '这个用户名已被使用')
  } else {
    user = await sql(db, 'SELECT * FROM users WHERE name_key=?', key).first()
    const hash = await deriveKey(password, user?.salt || secret(16), user?.iterations || ITERATIONS)
    requireThat(user && equalHash(hash, user.password_hash), 401, '用户名或密码错误')
  }
  const token = secret()
  const previous = readToken(request)
  const jobs = [
    sql(db, 'DELETE FROM sessions WHERE expires_at<=?', now),
    sql(db, 'DELETE FROM rate_limits WHERE expires_at<=?', now),
    sql(db, 'INSERT INTO sessions(digest,user_id,expires_at) VALUES(?,?,?)',
      await digest(token), user.id, now + SESSION_LIFETIME)
  ]
  if (previous) jobs.push(sql(db, 'DELETE FROM sessions WHERE digest=?', await digest(previous)))
  await db.batch(jobs)
  return json({user:user.name}, 200, cookie(request,token))
}

// A group table keeps the host at seat 0 and never renumbers other seats.
const occupants = row => [row.host_id,row.guest_id,row.guest2_id,row.guest3_id].slice(0,row.capacity)
const botSeats = row => occupants(row).flatMap((_,i)=>row.bot_mask & (1<<i) ? [i] : [])
function playerSeat(row,id) {
  if(id==null)return null
  if(row.capacity){
    const seat=occupants(row).indexOf(id)
    return seat<0?null:seat
  }
  return row.host_id===id?row.host_seat:row.guest_id===id?1-row.host_seat:null
}
// Expiry is a deadline, independent of traffic and server timers. Finished games stay finished.
const statusOf = (row,now=Date.now()) => row.status !== 'finished' && row.expires_at <= now ? 'expired' : row.status
const playersOf = row => {
  if(row.capacity){
    const names=[row.host,row.guest,row.guest2,row.guest3]
    return names.slice(0,row.capacity).map((name,i)=>row.bot_mask & (1<<i)?'策略 AI '+(i+1):name)
  }
  const opponent = row.ai ? '策略 AI' : row.guest
  return row.host_seat ? [opponent,row.host] : [row.host,opponent]
}

// During simultaneous decisions neither player alone owes a move until the
// other has submitted. During a nested event the chooser can differ from the
// phasing player, and an out-of-turn optional action does not transfer the clock.
function pendingSeat(game,state) {
  if (game === 'twilight' && state.wait?.seat !== -1) return state.wait?.seat
  if (game === 'twilight' || game === 'poles') {
    const decisions = game === 'twilight' ? state.headlines : state.pending
    const waiting = [0,1].filter(seat => decisions[seat] == null)
    return waiting.length === 1 ? waiting[0] : null
  }
  return state.turn
}

function closedResult(row,kind,loser) {
  if(row.capacity){
    const players=playersOf(row)
    requireThat(Number.isInteger(loser)&&loser>=0&&loser<players.length,409,'无法确认待行动的座位')
    const winners=players.map((_,i)=>i).filter(i=>i!==loser)
    const reason=players[loser]+(kind==='timeout'?' 超时未行动，判负。':' 认输。')
    return {kind,loser,winners,winner:winners.length===1?winners[0]:null,reason:reason+'其余玩家获胜。'}
  }
  if (loser !== 0 && loser !== 1)
    return {kind,winner:null,reason:'房间已满 48 小时，双方都未提交本轮选择，本局判和。'}
  const players = playersOf(row)
  const reason = kind === 'timeout'
    ? '房间已满 48 小时，' + players[loser] + ' 未完成当前行动，判负。'
    : players[loser] + ' 认输。'
  return {kind,winner:1-loser,reason:reason + players[1-loser] + ' 获胜。'}
}

const draftColumns = `
  CASE WHEN r.game='twilight' AND r.status='playing' THEN json_extract(r.state,'$.draft.p') END AS drafting,
  CASE WHEN r.game='twilight' AND r.status='playing' THEN json_extract(r.state,'$.draft.version') END AS public_version`
const groupColumns='r.capacity,r.guest2_id,r.guest3_id,r.bot_mask'
const selectRooms = full => `SELECT r.id,r.game,${groupColumns},r.host_seat,r.optional_cards,r.civil_war,r.host_id,r.guest_id,r.ai,r.private,
  r.created_at,r.expires_at,r.status,r.version,r.revision,r.result,h.name AS host,g.name AS guest,g2.name AS guest2,g3.name AS guest3,
  ${draftColumns}
  ,CASE WHEN r.game='brass' THEN json_extract(r.state,'$.intro') END AS intro
  ${full ? ',r.state' : `,CASE WHEN r.status='playing' THEN
    CASE WHEN r.game='twilight' THEN json_extract(r.state,'$.wait.seat')
         WHEN r.game<>'poles' THEN json_extract(r.state,'$.turn') END END AS chooser,
    CASE WHEN r.status='playing' AND r.game='twilight' AND json_extract(r.state,'$.wait.seat')=-1 THEN
      (json_extract(r.state,'$.headlines[0]') IS NULL)+2*(json_extract(r.state,'$.headlines[1]') IS NULL)
    END AS choosing_mask`}
  FROM rooms r JOIN users h ON h.id=r.host_id LEFT JOIN users g ON g.id=r.guest_id
  LEFT JOIN users g2 ON g2.id=r.guest2_id LEFT JOIN users g3 ON g3.id=r.guest3_id`

function visibleVersion(row,seat) {
  return row.status==='playing' && row.drafting!=null && row.drafting!==seat && row.public_version!=null
    ? row.public_version : row.version
}

function present(row, userId, full = false, now=Date.now()) {
  const seat = playerSeat(row, userId)
  const data = {
    id:row.id, game:row.game, seat, status:statusOf(row,now),
    players:playersOf(row),
    hostSeat:row.host_seat,optional:!!row.optional_cards,civilWar:!!row.civil_war,
    ai:!!row.ai, private:!!row.private, version:visibleVersion(row,seat),
    createdAt:row.created_at, expiresAt:row.expires_at, result:JSON.parse(row.result)
  }
  if(row.intro)data.intro=true
  if(row.capacity)Object.assign(data,{capacity:row.capacity,bots:botSeats(row)})
  if (data.result?.kind === 'timeout') data.status = 'expired'
  // Return only this seat's duty. Never include pending cards, a draft
  // prompt, or the submission mask in a lobby response.
  if (!full && seat!==null && data.status==='playing' && row.chooser!=null)
    data.myTurn=row.chooser===-1?Boolean(row.choosing_mask & (1<<seat)):seat===row.chooser
  if (full) {
    requireThat(seat !== null, 403, '请先加入房间')
    const game = games[row.game]
    // A waiting room can carry game options before any cards are dealt.
    const saved = row.status==='waiting' ? null : JSON.parse(row.state)
    const state = data.result?.kind && game.committed ? game.committed(saved) : saved
    data.view = state == null ? null : game.view(state, seat)
    data.logs = state == null ? [] : game.logs(state,seat)
    if (data.result?.kind === 'resign' || data.result?.kind === 'timeout') {
      // Freeze the existing private view. Do not resolve outstanding secret
      // decisions or disclose an opponent's hidden selection to show a result.
      data.view.result = data.result
      if (data.view.legal) data.view.legal = []
      if (data.view.options) {
        data.view.options = []
        data.view.retract = null
        data.view.undo = null
        data.view.prompt = data.result.reason
      }
      data.logs.push(data.result.reason)
    }
  }
  return data
}

async function listRooms(db, user, scope) {
  const query = selectRooms(false)
  const open = scope!=='mine' && sql(db, query + ` WHERE r.status='waiting' AND r.private=0 AND r.expires_at>?
    AND (r.capacity IS NULL OR (r.guest_id IS NULL AND (r.bot_mask & 2)=0)
      OR (r.capacity>=3 AND r.guest2_id IS NULL AND (r.bot_mask & 4)=0)
      OR (r.capacity=4 AND r.guest3_id IS NULL AND (r.bot_mask & 8)=0))
    ORDER BY r.created_at DESC LIMIT 100`, Date.now())
  const own = scope!=='public' && user && sql(db, query + ` WHERE r.host_id=? OR r.guest_id=? OR r.guest2_id=? OR r.guest3_id=?
    ORDER BY r.created_at DESC`, user.id,user.id,user.id,user.id)
  const queries=[open,own].filter(Boolean)
  const rows=queries.length ? await db.batch(queries) : []
  const lobby=open?rows.shift():null, mine=own?rows.shift():null
  const now = Date.now()
  const rooms = []
  for (const row of mine?.results || []) {
    const resolved = await settleTimeout(db,row,user,now)
    rooms.push(present(resolved,user.id,false,now))
  }
  return json({
    rooms,
    public:(lobby?.results||[]).map(r => present(r,user?.id)).filter(r => r.status === 'waiting')
  })
}
async function loadRoom(db, id) {
  const row = await sql(db, selectRooms(true) + ' WHERE r.id=?', id).first()
  requireThat(row, 404, '找不到房间，请检查房间号')
  return row
}
async function roomResponse(db,id,user,loaded,known) {
  const row = loaded ?? await loadRoom(db,id)
  requireThat(playerSeat(row,user.id) !== null,403,'请先加入房间')
  const now = Date.now()
  const room=present(await settleTimeout(db,row,user,now),user.id,true,now)
  return json(await packet(room,known))
}

// Bound the lifetime and query count of every wait. No shared process state
// or sticky sessions are needed. Never expose the private revision counter.
function sleep(ms,signal) {
  if(signal.aborted)return Promise.resolve()
  return new Promise(resolve=>{
    const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',done);resolve()}
    const timer=setTimeout(done,ms)
    signal.addEventListener('abort',done,{once:true})
  })
}
async function syncRoom(db,id,user,request,known) {
  if(!known)return roomResponse(db,id,user)
  const key=known.split(':',1)[0]
  const wait=request.headers.get('X-Room-Wait')==='1'
  const deadline=Date.now()+8000
  for(let attempt=0;attempt<=5;attempt++){
    const head=await sql(db,`SELECT r.id,r.host_id,r.guest_id,r.host_seat,${groupColumns},r.created_at,
      r.expires_at,r.status,r.version,${draftColumns} FROM rooms r WHERE r.id=?`,id).first()
    requireThat(head,404,'找不到房间，请检查房间号')
    const seat=playerSeat(head,user.id)
    requireThat(seat!==null,403,'请先加入房间')
    const now=Date.now()
    const current=stamp({id,createdAt:head.created_at,seat,version:visibleVersion(head,seat),status:head.status})
    if(key!==current || head.expires_at<=now || head.status==='finished'){
      // A login can expire or be revoked while the request is suspended.
      if(attempt)requireThat((await currentUser(db,request))?.id===user.id,401,'请先登录')
      return roomResponse(db,id,user,null,known)
    }
    if(!wait||attempt===5||now>=deadline||request.signal.aborted)break
    await sleep(Math.min(1600,deadline-now,head.expires_at-now),request.signal)
    if(request.signal.aborted)break
  }
  return json({unchanged:true})
}

// Randomized revision binds each snapshot to this specific write. In the same D1
// transaction a stale CAS writes neither the state nor a duplicate event.
async function commit(db, statement, id, revision, actor, command, encoded=null) {
  const archive = sql(db, `INSERT INTO room_events(room_id,version,actor_id,created_at,command,state)
    SELECT id,version,?,?,?,COALESCE(?,state) FROM rooms WHERE id=? AND revision=?`,
    actor, Date.now(), JSON.stringify(command), encoded, id, revision)
  const [write] = await db.batch([statement,archive])
  return changed(write)
}

// Store an administrative result alongside the exact final game snapshot.
// A resignation competes with moves via the same revision lock. At the
// deadline only timeout can win the lock, never a late move or resignation.
async function closeGame(db,row,user,result) {
  const revision = secret(16)
  const timeout = result.kind === 'timeout'
  const now = Date.now()
  const update = sql(db,`UPDATE rooms SET result=?,status='finished',version=version+1,revision=?
    WHERE id=? AND revision=? AND status='playing' AND expires_at ${timeout ? '<=' : '>'} ?`,
    JSON.stringify(result),revision,row.id,row.revision,now)
  return commit(db,update,row.id,revision,user.id,{
    type:result.kind,result,endedAt:timeout ? row.expires_at : now
  })
}

// The deadline applies even with no browsers open. The first member to
// request the room or their history persists the automatic ruling once.
async function settleTimeout(db,row,user,now) {
  if (row.status !== 'playing' || row.expires_at > now) return row
  if (row.state === undefined) row = await loadRoom(db,row.id)
  for (let retry=0; retry<4; retry++) {
    if (row.status !== 'playing') return row
    const loser = pendingSeat(row.game,JSON.parse(row.state))
    const result = closedResult(row,'timeout',loser)
    if (await closeGame(db,row,user,result))
      return {...row,status:'finished',result:JSON.stringify(result),version:row.version+1}
    row = await loadRoom(db,row.id)
  }
  throw new RequestError(409,'房间正在结算，请稍后重试')
}

async function resign(db,id,user) {
  for (let retry=0; retry<4; retry++) {
    const row = await loadRoom(db,id)
    const seat = playerSeat(row,user.id)
    requireThat(seat !== null,403,'只有对局中的玩家可以认输')
    requireThat(statusOf(row) === 'playing',409,'只能在进行中的对局认输')
    if (await closeGame(db,row,user,closedResult(row,'resign',seat)))
      return roomResponse(db,id,user)
  }
  throw new RequestError(409,'房间刚刚更新，请刷新后重试')
}
function roomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from(crypto.getRandomValues(new Uint8Array(6)),byte => alphabet[byte & 31]).join('')
}
function playBot(game, state, seat) {
  // Some games force a pass and leave the AI on move.
  for (let i = 0; i < 64; i++) {
    if (game.result(state)) return state
    const action = game.bot(state,seat)
    if (action == null) return state
    state = game.play(state,seat,action)
  }
  throw new Error('AI exceeded the action limit')
}

// Group games expose the next decision as state.turn. All consecutive bot
// decisions are part of the triggering transaction, including a round change.
function playGroupBots(game,state,bots) {
  for(let i=0;i<128;i++){
    if(game.result(state)||!bots.includes(state.turn))return state
    const action=game.bot(state,state.turn)
    if(!action)throw new Error('AI has no action for its seat')
    state=game.play(state,state.turn,action)
  }
  throw new Error('AI exceeded the action limit')
}

// Update the lobby with the same revision guard as moves. A join retries
// against a newly occupied seat; a host command must match the visible roster.
async function updateSeats(db,row,user,operation,body){
  const id=row.id
  for(let retry=0;retry<5;retry++){
    const seat=playerSeat(row,user.id)
    if(operation==='join'&&seat!==null)return roomResponse(db,id,user,row)
    requireThat(statusOf(row)==='waiting',409,'房间已经开局或关闭')
    const game=games[row.game]
    if(operation==='bot'||operation==='start'){
      requireThat(user.id===row.host_id,403,'只有房主可以调整席位或开局')
      requireThat(body.version===row.version,409,'席位有变化，请刷新后重试')
    }
    const revision=secret(16)
    if(!row.capacity){
      requireThat(operation==='bot'&&body.add===true&&body.seat===1-row.host_seat&&typeof game.bot==='function',409,'该房间不支持此操作')
      const initial=game.create({optional:!!row.optional_cards,civilWar:!!row.civil_war})
      const state=playBot(game,initial,body.seat)
      const update=sql(db,`UPDATE rooms SET ai=1,private=1,status='playing',state=?,version=version+1,revision=?
        WHERE id=? AND revision=? AND status='waiting' AND expires_at>?`,
        JSON.stringify(state),revision,id,row.revision,Date.now())
      requireThat(await commit(db,update,id,revision,user.id,{type:'start',bots:[body.seat]}),409,'房间刚刚更新，请刷新后重试')
      return roomResponse(db,id,user)
    }
    const users=occupants(row)
    let mask=row.bot_mask, state=null
    const vacant=i=>users[i]==null&&!(mask & (1<<i))
    const command={type:operation}
    if(operation==='join'){
      const target=users.findIndex((_,i)=>vacant(i))
      requireThat(target>0,409,'房间已满')
      users[target]=user.id
      command.seat=target
    }else if(operation==='leave'){
      requireThat(seat>0,403,'只有等待中的非房主玩家可退出')
      users[seat]=null
      command.seat=seat
    }else if(operation==='bot'){
      const i=body.seat
      requireThat(typeof game.bot==='function'&&typeof body.add==='boolean'&&Number.isInteger(i)&&i>0&&i<row.capacity,400,'AI 席位设置无效')
      requireThat(users[i]==null&&vacant(i)===body.add,409,'该席位不可更改')
      mask^=1<<i
      Object.assign(command,{seat:i,add:body.add})
    }else if(operation==='start'){
      requireThat(!users.some((_,i)=>vacant(i)),409,'仍有空位，请邀请朋友或添加 AI')
      command.bots=botSeats(row)
      state=playGroupBots(game,game.create({playerCount:row.capacity,intro:!!row.intro}),command.bots)
    }
    const solo=!!state&&users.slice(1).every(id=>id==null)
    const update=sql(db,`UPDATE rooms SET guest_id=?,guest2_id=?,guest3_id=?,bot_mask=?,ai=?,
      status=?,state=?,version=version+1,revision=? WHERE id=? AND revision=? AND status='waiting' AND expires_at>?`,
      users[1],users[2]??null,users[3]??null,mask,+solo,state?'playing':'waiting',state?JSON.stringify(state):row.state,
      revision,id,row.revision,Date.now())
    if(await commit(db,update,id,revision,user.id,command)){
      return operation==='leave'?json({ok:true}):roomResponse(db,id,user)
    }
    if(operation!=='join'&&operation!=='leave')break
    row=await loadRoom(db,id)
  }
  throw new RequestError(409,'席位刚刚更新，请刷新后重试')
}

async function createRoom(db,user,body) {
  requireThat(typeof body.game === 'string' && Object.hasOwn(games, body.game), 400, '未找到游戏')
  const game = games[body.game]
  const {ai=false, private:hidden=false} = body
  const grouped=game.maxPlayers>2
  const capacity=grouped?(body.capacity??game.maxPlayers):null
  requireThat(grouped ? Number.isInteger(capacity)&&capacity>=2&&capacity<=Math.min(4,game.maxPlayers)
    : body.capacity===undefined||body.capacity===2,400,'不支持该人数')
  const intro=body.intro===undefined?false:body.intro
  requireThat(typeof intro==='boolean'&&(!intro||body.game==='brass'),400,'教学局设置无效')
  const hostSeat=body.game==='twilight' ? body.hostSeat??0 : 0
  const optional=body.game==='twilight' ? body.optional??true : false
  // Older clients and rooms keep the standard opening, even though the new
  // lobby explicitly selects the Chinese Civil War variant by default.
  const civilWar=body.game==='twilight' && body.civilWar!==undefined ? body.civilWar : false
  requireThat([0,1].includes(hostSeat)&&typeof optional==='boolean'&&typeof civilWar==='boolean',400,'游戏设置无效')
  requireThat(typeof ai === 'boolean' && typeof hidden === 'boolean', 400, '房间选项错误')
  requireThat(!ai || typeof game.bot === 'function', 400, '这款游戏暂不支持 AI')
  await throttle(db, 'create', String(user.id), 20, 60_000)
  const now = Date.now()
  const botMask=grouped&&ai?(1<<capacity)-2:0
  const initial=ai ? game.create(grouped?{playerCount:capacity,intro}:{optional,civilWar}) : null
  const state=ai?JSON.stringify(grouped?playGroupBots(game,initial,botSeats({capacity,bot_mask:botMask})):
    playBot(game,initial,1-hostSeat)):intro?JSON.stringify({intro}):null
  for (let retry=0; retry<4; retry++) {
    const id = roomCode(), revision = secret(16)
    const insert = sql(db, `INSERT INTO rooms
      (id,game,host_id,ai,private,created_at,expires_at,status,version,revision,state,host_seat,optional_cards,civil_war,capacity,bot_mask)
      VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
      id, body.game, user.id, +ai, +(ai || hidden), now, now+ROOM_LIFETIME,
      ai ? 'playing' : 'waiting', revision, state, hostSeat,+optional,+civilWar,capacity,botMask)
    if (await commit(db, insert, id, revision, user.id, {type:'create'}))
      return roomResponse(db,id,user)
  }
  throw new RequestError(503, '暂时无法分配房间号，请重试')
}

async function join(db, id, user) {
  await throttle(db,'join',String(user.id),40,60_000)
  const row = await loadRoom(db,id)
  if (playerSeat(row,user.id) !== null) return roomResponse(db,id,user,row)
  requireThat(statusOf(row) === 'waiting', 409, '房间已满或已关闭')
  if(row.capacity)return updateSeats(db,row,user,'join',{})
  const revision = secret(16)
  const update = sql(db, `UPDATE rooms SET guest_id=?,status='playing',state=?,
    version=version+1,revision=? WHERE id=? AND status='waiting' AND expires_at>? AND revision=?`,
    user.id, JSON.stringify(games[row.game].create({optional:!!row.optional_cards,civilWar:!!row.civil_war})), revision, id, Date.now(), row.revision)
  if (!await commit(db,update,id,revision,user.id,{type:'join'})) {
    const current = await loadRoom(db,id)
    requireThat(playerSeat(current,user.id) !== null,409,'房间已满或已关闭')
  }
  return roomResponse(db,id,user)
}

async function cancel(db, id, user) {
  const remove = await sql(db, `DELETE FROM rooms WHERE id=? AND host_id=?
    AND status='waiting' AND expires_at>?`,id,user.id,Date.now()).run()
  requireThat(changed(remove), 409, '只能取消自己仍在等待的房间')
  return json({ok:true})
}

async function play(db, id, user, action, known) {
  requireThat(action && typeof action === 'object' && !Array.isArray(action),400,'操作格式错误')
  for (let retry=0; retry<4; retry++) {
    const row = await loadRoom(db,id)
    const seat = playerSeat(row,user.id)
    requireThat(seat !== null,403,'只有房间中的玩家可以操作')
    requireThat(statusOf(row) === 'playing',409,'本局尚未开始或已结束')
    const game = games[row.game]
    const state = JSON.parse(row.state)
    let next
    try {
      next = game.play(state, seat, action)
    } catch (error) {
      throw new RequestError(409, error.message || '请检查操作后再试')
    }
    // Plan at the start of the round, before the human has submitted anything.
    if (row.capacity) next = playGroupBots(game,next,botSeats(row))
    else if (row.ai) next = playBot(game,next,1-row.host_seat)
    if(row.game==='twilight'&&next.draft)next.draft.version??=row.version
    const result = game.result(next)
    const revision = secret(16)
    // Keep the latest state independently resumable, including private drafts.
    // Checkpoint at turn transitions and game end, and bound every delta chain.
    const serialized=JSON.stringify(next)
    const version=row.version+1
    const checkpoint=!!result || version%64===0 || (row.game==='twilight' && state.turn!==next.turn)
    let encoded=null
    try {
      encoded=await encodeArchive(row.state,serialized,version,checkpoint)
    } catch {
      // A missing compression primitive must never cost a move or its history.
      console.warn('Falling back to an uncompressed game checkpoint')
    }
    const update = sql(db, `UPDATE rooms SET state=?,result=?,status=?,version=version+1,revision=?
      WHERE id=? AND revision=? AND status='playing' AND expires_at>?`,
      serialized, JSON.stringify(result), result ? 'finished' : 'playing', revision,
      id, row.revision, Date.now())
    if (await commit(db,update,id,revision,user.id,{type:'play',action},encoded)) {
      return roomResponse(db,id,user,null,known)
    }
    // Opponent committed first. Revalidate turn and action against the latest state.
  }
  throw new RequestError(409,'房间刚刚更新，请刷新后重试')
}

async function route(request, db) {
  const path = new URL(request.url).pathname
  const post = request.method === 'POST'
  requireThat(post || request.method === 'GET',405,'不支持此请求方式')
  const body = post ? await readBody(request) : null
  if (post && (path === '/api/register' || path === '/api/login'))
    return authenticate(db,request,body,path === '/api/register')
  if (post && path === '/api/logout') {
    const token = readToken(request)
    if (token) await sql(db,'DELETE FROM sessions WHERE digest=?',await digest(token)).run()
    return json({ok:true},200,cookie(request,''))
  }
  const user = await currentUser(db,request)
  if (!post && path === '/api/me') return json({user:user?.name || null})
  if (!post && path === '/api/rooms') return listRooms(db,user,new URL(request.url).searchParams.get('scope'))
  requireThat(user,401,'请先登录')
  if (post && path === '/api/rooms') return createRoom(db,user,body)

  const match = /^\/api\/rooms\/([a-zA-Z0-9]{6})(?:\/(join|cancel|play|resign|bot|start|leave))?$/.exec(path)
  requireThat(match,404,'找不到此地址')
  const id = match[1].toUpperCase()
  const operation = match[2]
  const known=request.headers.get('X-Room-Cursor')?.slice(0,180)
  if (!post && !operation) return syncRoom(db,id,user,request,known)
  if (post && ['bot','start','leave'].includes(operation))
    return updateSeats(db,await loadRoom(db,id),user,operation,body)
  if (post && operation === 'join') return join(db,id,user)
  if (post && operation === 'cancel') return cancel(db,id,user)
  if (post && operation === 'resign') return resign(db,id,user)
  if (post && operation === 'play') return play(db,id,user,body.action,known)
  throw new RequestError(405,'不支持此请求方式')
}

export async function api(request,db) {
  try {
    return await route(request,db)
  } catch (error) {
    if (error instanceof RequestError) return json({error:error.message},error.status)
    console.error('API failure',request.method,new URL(request.url).pathname,error.name,error.message)
    return json({error:'服务器未能完成操作，请稍后重试'},500)
  }
}
