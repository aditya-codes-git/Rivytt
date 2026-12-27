const fs=require('node:fs'),{join}=require('node:path'),assert=require('node:assert/strict');
const hash='4721f391ed90541fddacab5acf947aa0d3dc7d27b2e1e8eda2be8970586c3274';
module.exports=function fixture(language,dependency=false){
 const py=language==='python';
 const check=py?'test_invoice.py':'invoice_test.go';
 const files=py?{
  [check]:`import unittest
from subtotal import subtotal
from discount import discount
class TestInvoice(unittest.TestCase):
    def test_quantity(self): self.assertEqual(subtotal(127,3),381)
    def test_discount(self): self.assertEqual(discount(381,101),280)
    def test_floor(self): self.assertEqual(discount(300,320),0)
`,
  'subtotal.py':(dependency?'import six\n':'')+'def subtotal(unit, quantity): return unit + quantity\n',
  'discount.py':'def discount(total, amount): return total + amount\n'
 }:{
  [check]:`package invoice
import "testing"
func TestQuantity(t *testing.T) { if Subtotal(127,3)!=381 { t.Fatal("quantity") } }
func TestDiscount(t *testing.T) { if Discount(381,101)!=280 { t.Fatal("discount") } }
func TestFloor(t *testing.T) { if Discount(300,320)!=0 { t.Fatal("floor") } }
`,
  'subtotal.go':'package invoice\nfunc Subtotal(unit, quantity int) int { return unit + quantity }\n',
  'discount.go':'package invoice\nfunc Discount(total, amount int) int { return total + amount }\n'
 };
 const paths=Object.keys(files).slice(1);
 if(dependency)files['requirements.txt']='six==1.17.0 --hash=sha256:'+hash+'\n';
 const edits=paths.map(path=>({path,after:files[path].replace('unit + quantity','unit * quantity').replace('total + amount','max(0, total - amount)')}));
 const proposal={version:1,questions:[],tasks:[{id:'invoice',goal:'Fix invoice totals',acceptance:['Correct invoice totals'],dependsOn:[],readPaths:paths,checks:[check],edits}]};
 function setup(dir){
  for(const [name,text] of Object.entries(files))fs.writeFileSync(join(dir,name),text,{flag:'wx'});
  return ()=>{for(const [name,text] of Object.entries(files))assert.equal(fs.readFileSync(join(dir,name),'utf8'),text);};
 }
 return {files,check,setup,proposal,goal:'Fix invoice calculation in '+language+'. Multiply unit price by quantity and subtract the discount, clamping at zero.'};
};
