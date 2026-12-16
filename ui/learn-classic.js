// Rebuild each position with the same legal moves as a real room. Keep the
// student's seat through the opponent's replies, until we change examples.
export function classic(game,n) {
  const id=n===15?'gomoku':'reversi'
  const index=key=>(Number(key.slice(1))-1)*n+key.charCodeAt(0)-65
  const cell=key=>'.cg-board [data-cell="'+index(key)+'"]'
  function play({position,seat},action){
    return {position:game.play(position,seat,action),seat}
  }
  function reply(sequence){
    return ({position,seat})=>{
      for(const key of sequence.split(' ')){
        position=game.play(position,position.turn,{ply:position.ply,index:index(key)})
      }
      return {position,seat}
    }
  }
  function setup(sequence=''){
    return ()=>{
      const start={position:game.create(),seat:0}
      const {position}=sequence?reply(sequence)(start):start
      return {position,seat:position.turn}
    }
  }
  function chapter(title,sequence,steps){
    return {
      title,steps,start:setup(sequence),play,
      room({position,seat}){
        const result=game.result(position)
        return {game:id,id:'LESSON',createdAt:1,version:position.ply,seat,
          players:seat===0?['学员','陪练']:['陪练','学员'],status:result?'finished':'playing',
          view:game.view(position),result,logs:game.logs(position)}
      }
    }
  }

  const tour=(title,focus,text)=>({kind:'tour',title,focus,text})
  const concept=(title,text)=>({kind:'concept',title,text})
  const place=(key,rule,text,context)=>({rule,text,context,target:cell(key),submit:true})
  const show=(text,advance,focus='.cg-report',context)=>({text,focus,advance,context})
  const preview=(key,rule,result,context)=>[
    {target:'[data-guard]',rule:'默认点一下就会落子。先开预览，手指点偏了也能改。',text:'点「防误触」把它打开。'},
    {target:cell(key),rule,context,text:'点 '+key+' 预览这一手。'},
    {target:'[data-commit]',submit:true,context:cell(key),rule:result,text:'点「落子 '+key+'」确认。'}
  ]
  const review=(ply,rule,context)=>[
    {target:'.cg-side summary',rule:'想看清刚才的变化，可以回到任意一手。回放不会改变棋局。',text:'展开「棋谱与回放」。',
      enter(doc){doc.querySelector('.cg-side details').open=false}},
    {target:'.cg-timeline [data-ply="'+ply+'"]',rule:'棋谱按时间倒序排列，刚下完的那一手在最上面。',text:'点第 '+ply+' 手的记录。',
      enter(doc){doc.querySelector('.cg-side details').open=true}},
    {target:'[data-live]',rule,context,text:'点「返回棋局」继续下棋。'}
  ]
  return {chapter,place,show,reply,setup,preview,review,cell,tour,concept}
}
