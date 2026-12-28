const {appendFileSync,writeFileSync,readFileSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');

const goal='Fix the dashboard login rule and correct analytics totals';
const accepted={
 'login.cjs':"module.exports = { metric:'events', allow:role=>role==='member' };\n",
 'analytics.py':"METRIC = 'events'\ndef total(values):\n    return sum(values)\n"
};
const files={
 'login.cjs':"// login fixture\nmodule.exports = { metric:'hits', allow:role=>false };\n",
 'analytics.py':"# analytics fixture\nMETRIC = 'hits'\ndef total(values):\n    return 0\n",
 'login.test.cjs':"const test=require('node:test'),a=require('node:assert/strict'),login=require('./login.cjs');test('member gate',()=>{a.equal(login.allow('member'),true);a.equal(login.allow('guest'),false)});",
 'test_analytics.py':"import unittest\nfrom analytics import total\nclass Totals(unittest.TestCase):\n    def test_sum(self):\n        self.assertEqual(total([2, 5]), 7)\n",
 'integration.test.cjs':`const test=require('node:test'),a=require('node:assert/strict'),{readFileSync}=require('node:fs');
 const login=require('./login.cjs');
 test('dashboard metrics contract',()=>{
   a.equal(login.metric,'events');a.equal(login.allow('member'),true);
   a.match(readFileSync('./analytics.py','utf8'),/^METRIC = 'events'$/m);
 });`
};
const goAccepted={...accepted,'analytics.go':"package dashboard\nconst Metric = \"events\"\nfunc Total(values []int) int { n:=0; for _, value := range values { n+=value }; return n }\n"};
delete goAccepted['analytics.py'];
const goFiles={
 'login.cjs':files['login.cjs'],'login.test.cjs':files['login.test.cjs'],
 'analytics.go':"package dashboard\n// Go analytics fixture\nconst Metric = \"hits\"\nfunc Total(values []int) int { return 0 }\n",
 'analytics_test.go':"package dashboard\nimport \"testing\"\nfunc TestTotal(t *testing.T){ if Total([]int{2,5})!=7 { t.Fatal(\"wrong total\") } }\n",
 'integration.test.cjs':files['integration.test.cjs'].replace('analytics.py','analytics.go').replace("^METRIC = 'events'$",'^const Metric = "events"$')
};
function setup(root,go=false){
 const input=go?goFiles:files;
 for(const [path,text] of Object.entries(input))writeFileSync(join(root,path),text,{flag:'wx'});
 return ()=>{for(const [path,text] of Object.entries(input))assert.equal(readFileSync(join(root,path),'utf8'),text);};
}
async function generate(input,capture,modes){
 const go=modes.includes('--go-t11');
 const analytics=input.includes(go?'// Go analytics fixture':'# analytics fixture');
 const path=analytics?(go?'analytics.go':'analytics.py'):'login.cjs';
 const check=analytics?(go?'analytics_test.go':'test_analytics.py'):'login.test.cjs';
 const expected=go?goAccepted:accepted;
 assert.equal(input.includes('// login fixture'),!analytics);
 assert.doesNotMatch(input,/test_sum|member gate|dashboard metrics contract|integration.test/);
 const record=(status)=>appendFileSync(capture+'.events',JSON.stringify({path,status,at:Date.now()})+'\n');
 record('start');
 await new Promise(resolve=>setTimeout(resolve,modes.includes('--hold')?15000:2200));
 record('end');
 if(analytics&&modes.includes('--drop'))process.exit(1);
 if(analytics&&modes.includes('--drop-once')&&!existsSync(capture+'.dropped')){
   writeFileSync(capture+'.dropped','fixture exit\n',{flag:'wx'});
   process.exit(1);
 }
 const after=modes.includes('--conflict')&&analytics?'':modes.includes('--repair')&&analytics&&!input.includes('previous proposal')?
   expected[path].replace('sum(values)','0'):expected[path];
 return {version:1,questions:[],tasks:[{id:'change',goal:'Correct dashboard',acceptance:['Run independent test'],
   dependsOn:[],readPaths:[path],checks:[check],edits:[{path:after?path:'login.cjs',after:after||expected['login.cjs']}]}]};
}
module.exports={goal,accepted,goAccepted,files,setup,generate};
