export const hotSource=`const body=document.querySelector('#app')!;
if(!body.querySelector('button')){
  body.innerHTML='<h1></h1><button>Count 0</button>';
  const button=body.querySelector('button')!;
  let count=0;
  button.addEventListener('click',()=>{button.textContent='Count '+ ++count});
}
body.querySelector('h1')!.textContent='Private hot counter';
if(import.meta.hot)import.meta.hot.accept();
`;
