import {useEffect,useState} from 'react';
import {createToaster,GlassToaster} from './components/liquid-glass/glass-toast';
import {selectCssGlass} from './components/liquid-glass/engine';
import './notice-toast.css';

selectCssGlass();

export default function NoticeToaster({message}:{message:string}){
  const [toast]=useState(()=>createToaster());

  useEffect(()=>{
    if(message)toast.success(message);
  },[message,toast]);

  return <GlassToaster toaster={toast} gather={false} side="bottom" align="end"
    title="Notifications" aria-label="Notifications" className="rivytt-notice-toaster"/>;
}
