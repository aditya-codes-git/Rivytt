export function suggestedMode(text:string,empty:boolean){
 if(empty){
   if(/\bexpenses?\b/i.test(text))return {id:'node',name:'Expense tracker · UI + API'} as const;
   if(/\b(endpoint|json api|http server)\b/i.test(text))return {id:'http',name:'Node JSON endpoint'} as const;
   if(/\b(task list|todo list|to-do list)\b/i.test(text))return {id:'vite',name:'Vite task list'} as const;
   return null;
 }
 if(/^(how|why|what|explain|discuss|where|can you explain)\b/i.test(text.trim()))return {id:'ask',name:'Ask / discuss'} as const;
 if(/\b(fix|repair)\b/i.test(text)&&/\b(test|failing|regression|failed)\b/i.test(text))return {id:'repair',name:'Fix failing test'} as const;
 if(/^(fix|change|add|edit|update)\b.+(?:\band\b|\bthen\b|;|\n)\s*(fix|change|add|edit|update)\b/is.test(text.trim()))return {id:'split',name:'Split 2–4 tasks'} as const;
 if(/^(fix|change|add|edit|update|create|implement)\b/i.test(text.trim()))return {id:'plan',name:'Plan change'} as const;
 return null;
}
