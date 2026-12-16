import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeArchive, decodeArchive, isCheckpoint } from '../server/archive.mjs'

test('Legacy JSON, null entries and independent versioned checkpoints', async () => {
  for (const old of [null,'null',' {"a": 0, "b": 2 }','"~1D5:"']) {
    assert.equal(isCheckpoint(old),true)
    assert.equal(await decodeArchive(null,old,2),old)
  }
  assert.equal(await encodeArchive('{}',null,3),null)
  for (const text of ['{}',JSON.stringify({log:['红方🎴'.repeat(4096)]})]) {
    const encoded = await encodeArchive('[]',text,8,true)
    assert.equal(isCheckpoint(encoded),true)
    if (text.length>1000) assert.ok(encoded.length<500)
    assert.equal(await decodeArchive(null,encoded,8),text)
    await assert.rejects(decodeArchive('[]',encoded,9),/version/)
  }
})

test('Wrong previous snapshot, wrong version or damaged bytes cannot silently change replay',async()=>{
  const previous='{"version":1}', next='{"version":2}'
  const value = await encodeArchive(previous,next,2)
  assert.equal(isCheckpoint(value),false)
  await assert.rejects(decodeArchive(null,value,2),/base/)
  await assert.rejects(decodeArchive(next,value,2),/base/)
  await assert.rejects(decodeArchive(previous,value,3),/version/)
  await assert.rejects(decodeArchive(previous,value.slice(0,-1)+' ',2),/checksum/)
  await assert.rejects(decodeArchive(previous,value.slice(0,-1),2))
  assert.equal(await decodeArchive(previous,value,2),next)
})

test('Repeated logs and private draft copies use ranges without reserializing JSON',async()=>{
  const inf = Array.from({length:120},(_,i)=>['旗帜🚩'+i,i])
  const base = {turn:3,inf,flags:{},queue:[]}
  const log = [' ". ,🚩🧩 aaaa'.repeat(4000)]
  const prev = JSON.stringify({...base,log})
  const next = JSON.stringify({...base,turn:4,log:[...log,'新选择'],draft:{base}})
  const encoded = await encodeArchive(prev,next,77)
  assert.ok(Buffer.byteLength(encoded)<220)
  assert.equal(await decodeArchive(prev,encoded,77),next)
})

test('Mixed incremental chain with emoji changes, large literals and gzip checkpoints',async()=>{
  let source=null, restored=null
  for(let i=1;i<=55;i++) {
    const name='甲'.repeat(i)+'🙃'+'乙'.repeat(64-i)
    const raw=' '+JSON.stringify([name,...Array(20).fill(i%2?'🙃'.repeat(140):'🙂'.repeat(140)),i,null])+' '
    const encoded=await encodeArchive(source,raw,i,i%12===0)
    assert.equal(isCheckpoint(encoded),i===1||i%12===0)
    if(isCheckpoint(encoded))restored=null
    restored=await decodeArchive(restored,encoded,i)
    assert.equal(restored,raw)
    source=raw
  }
})
