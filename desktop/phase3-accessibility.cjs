const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {setTimeout: delay} = require('node:timers/promises');

module.exports = async function audit({window, ev, axePath, name, labels, records, levels = [1, 2]}) {
  const wc = window.webContents;
  const theme = await ev('document.documentElement.dataset.theme');
  const zoom = wc.getZoomFactor();
  await ev(readFileSync(axePath, 'utf8') + ';true');
  wc.debugger.attach('1.3');
  try {
    await wc.debugger.sendCommand('Accessibility.enable');
    await wc.debugger.sendCommand('Emulation.setEmulatedMedia', {
      features: [{name: 'prefers-reduced-motion', value: 'reduce'}],
    });
    assert.ok(await ev('matchMedia("(prefers-reduced-motion: reduce)").matches'));
    for (const scale of levels) for (const color of ['dark', 'light']) {
      wc.setZoomFactor(scale);
      await ev('document.documentElement.dataset.theme=' + JSON.stringify(color) + ';true');
      await delay(100);
      const audit = await ev(`axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(result=>({
        violations:result.violations.map(rule=>({id:rule.id,targets:rule.nodes.map(node=>node.target)})),
        manual:result.incomplete.map(rule=>({id:rule.id,targets:rule.nodes.map(node=>node.target)})),
      }))`);
      const contrast = audit.manual.filter(rule => rule.id === "color-contrast").flatMap(rule => rule.targets);
      const checked = contrast.length ? await ev(`((targets)=>{
        const canvas=document.createElement("canvas");canvas.width=canvas.height=1;
        const pixel=canvas.getContext("2d",{willReadFrequently:true});
        const rgb=color=>{pixel.clearRect(0,0,1,1);pixel.fillStyle=color;pixel.fillRect(0,0,1,1);return [...pixel.getImageData(0,0,1,1).data];};
        const luminance=channels=>channels.slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
         .reduce((total,n,i)=>total+n*[.2126,.7152,.0722][i],0);
        return targets.map(target=>{
          if(target.length!==1)return null;
          const node=document.querySelector(target[0]);
          if(!node)return null;
          const style=getComputedStyle(node), chain=[];
          for(let current=node;current;current=current.parentElement){
            const computed=getComputedStyle(current);
            if(computed.backgroundImage!=="none"||computed.opacity!=="1")return null;
            chain.push(computed.backgroundColor);
            if(rgb(computed.backgroundColor)[3]===255)break;
          }
          pixel.clearRect(0,0,1,1);pixel.fillStyle="#fff";pixel.fillRect(0,0,1,1);
          for(const background of chain.reverse()){pixel.fillStyle=background;pixel.fillRect(0,0,1,1);}
          const bg=luminance([...pixel.getImageData(0,0,1,1).data]);
          pixel.fillStyle=style.color;pixel.fillRect(0,0,1,1);
          const fg=luminance([...pixel.getImageData(0,0,1,1).data]);
          return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
        });
      })(${JSON.stringify(contrast)})`) : [];
      records.push({name, scale, theme: color, ...audit, contrastRatios: checked});
      assert.ok(checked.every(ratio => ratio !== null && ratio >= 4.5), name + " contrast " + JSON.stringify(checked));
      assert.deepEqual(audit.violations, [], name + ' ' + color + ' ' + scale);
      assert.ok(await ev('document.documentElement.scrollWidth <= innerWidth + 1'), name + ' page overflow');
      const {nodes} = await wc.debugger.sendCommand('Accessibility.getFullAXTree');
      for (const label of labels) {
        assert.ok(nodes.some(node => !node.ignored && node.name?.value === label), name + ' is missing ' + label);
      }
    }
  } finally {
    wc.debugger.detach();
    wc.setZoomFactor(zoom);
    await ev('document.documentElement.dataset.theme=' + JSON.stringify(theme) + ';true');
  }
};
