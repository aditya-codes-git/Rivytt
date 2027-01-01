import {Flyout} from './Flyout';
export type PermissionMode='full'|'ask'|'auto'|'bypass';
export const permissionLabels:Record<PermissionMode,string>={
  full:'Full access',ask:'Ask for approval',auto:'Approve for me',bypass:'Bypass permissions'
};
const descriptions:Record<PermissionMode,string>={
  full:'Allows project context, edits and local commands. Sensitive actions still ask.',
  ask:'Asks before project changes and commands.',
  auto:'Handles routine work. Asks when more access is needed.',
  bypass:'Skips action confirmations in this workspace.'
};
export function PermissionPicker({value,disabled,onChange}:{value:PermissionMode;disabled:boolean;onChange:(mode:PermissionMode)=>void}){
  return <Flyout className="permission-picker" label={'Permissions: '+permissionLabels[value]} disabled={disabled}
    trigger={<><span>{permissionLabels[value]}</span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" aria-hidden="true"><path d="m3 4 3 3 3-3"/></svg></>}>
    {(['full','ask','auto','bypass'] as const).map(mode=><button type="button" key={mode} data-permission={mode}
      aria-pressed={mode===value} onClick={()=>onChange(mode)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        {mode==='ask'?<path d="M8 13V5a2 2 0 0 1 4 0v6-7a2 2 0 0 1 4 0v7-5a2 2 0 0 1 4 0v9c0 5-3 7-7 7-3 0-5-2-7-5l-3-4a2 2 0 0 1 3-2l2 2Z"/>:<>
          <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/>
          {mode==='auto'?<path d="m8 12 3 3 5-6"/>:<path d="M12 7v6m0 3v1"/>}
        </>}
      </svg>
      <span className="permission-copy"><strong>{permissionLabels[mode]}</strong><span>{descriptions[mode]}</span></span>
      {mode===value&&<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>}
    </button>)}
  </Flyout>;
}
