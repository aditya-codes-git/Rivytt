// A new offline app can name local helper modules and styles. No directory walks,
// implicit dependencies, alternate entry points or arbitrary extensions.
function assets(paths){
 const result=[];
 for(const path of paths){
  if(!/^(?:src\/[a-z][a-z0-9_-]{0,39}\.js|styles\/[a-z][a-z0-9_-]{0,39}\.css)$/.test(path)||
    /\/(?:con|prn|aux|nul|com\d|lpt\d)\./.test(path)||result.includes(path)||result.length===4)
    throw Error('Use up to four distinct local assets under src/*.js or styles/*.css.');
  result.push(path);
 }
 return result;
}
function requested(prompt){
 const names=[...prompt.matchAll(/(?:^|[\s"'\x60(])((?:src|styles)\/[\w./-]+?\.(?:js|css))(?=$|[\s"'\x60),.!])/gi)].map(m=>m[1]);
 return assets(new Set(names));
}
module.exports={assets,requested};
