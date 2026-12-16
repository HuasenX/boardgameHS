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
  const place=(key,text)=>({text,target:cell(key),submit:true})
  const show=(text,advance,focus='.cg-report')=>({text,focus,advance})
  const preview=(key,instruction,result)=>[
    {target:'[data-guard]',text:'点「防误触」开启预览。实战中默认单击就会落子，开启后可以先检查位置。'},
    {target:cell(key),text:instruction},
    {target:'[data-commit]',submit:true,text:result+'点「落子 '+key+'」提交。'}
  ]
  const review=(ply,instruction)=>[
    {target:'.cg-side summary',text:'展开「棋谱与回放」。每一手都记录了落点和结果，随时可回看。',
      enter(doc){doc.querySelector('.cg-side details').open=false}},
    {target:'.cg-timeline [data-ply="'+ply+'"]',text:'点棋谱中的第 '+ply+' 手，回到这一手刚落下的时刻。',
      enter(doc){doc.querySelector('.cg-side details').open=true}},
    {target:'[data-live]',text:instruction+'回放中不能落子。点「返回棋局」继续。'}
  ]
  return {chapter,place,show,reply,setup,preview,review,cell}
}
