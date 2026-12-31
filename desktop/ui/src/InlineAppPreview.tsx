import {useEffect,useState} from 'react';

export function InlineAppPreview({id,deliveryId}:{id:string;deliveryId:string}){
  const [url,setUrl]=useState('');
  const [error,setError]=useState(false);
  useEffect(()=>{
    const api=window.rivyttDesktop;
    const release=(url:string)=>void api.workspace({action:'inline-preview-close',url}).catch(()=>{});
    let disposed=false,lease='';
    void api.workspace({action:'inline-preview',id,deliveryId}).then(value=>{
      if(typeof value!=='string'||!/^rivytt-preview:\/\/[0-9a-f-]{36}\/index\.html$/.test(value))throw Error('Invalid preview');
      if(disposed){release(value);return;}
      lease=value;
      setUrl(value);
    }).catch(()=>{if(!disposed)setError(true);});
    return ()=>{disposed=true;if(lease)release(lease);};
  },[id,deliveryId]);
  if(error)return <p role="status">Could not load the interactive preview. Close it and try again.</p>;
  if(!url)return <p role="status">Loading app preview…</p>;
  return <iframe className="chat-app-preview" title="Interactive app preview" src={url} sandbox="allow-scripts allow-same-origin allow-forms"/>;
}
