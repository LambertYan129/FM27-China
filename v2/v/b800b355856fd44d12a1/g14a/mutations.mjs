// Issued only for operations that commit business state, never for a preview.
export function commits(op,args){
 return ['write','reverse','reverseEntry','freeze','publish','reviewMember','setEntry','myName','commit'].includes(op)||
  op==='newPlayer'&&Object.hasOwn(args,'token')||op==='exchange'&&['confirm','freeze'].includes(args.action)||
  op==='avatar'&&args.photo_in!=null
}
