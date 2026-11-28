// Generate the input with MAKE4HT_DIVISION_TEST_PAGE when running the Perl test.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const file=process.env.MAKE4HT_DIVISION_TEST_PAGE;
if(!file)throw new Error('Set MAKE4HT_DIVISION_TEST_PAGE to the generated Perl regression page.');
const out=process.env.MAKE4HT_DIVISION_QA_DIR||path.dirname(file);
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:900},javaScriptEnabled:false}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));await page.goto(pathToFileURL(path.resolve(file)).href);
  assert.equal(await page.locator('#before .pl-math-division-slash').count(),0);
  assert.equal(await page.locator('#after .pl-math-division-slash').count(),7);
  assert.equal(await page.locator('#before .pl-make4ht-content').textContent(),await page.locator('#after .pl-make4ht-content').textContent());
  const margins=await page.locator('#after .pl-math-division-slash').evaluateAll(spans=>spans.map(s=>{const c=getComputedStyle(s);return{left:parseFloat(c.marginLeft),right:parseFloat(c.marginRight),em:parseFloat(c.fontSize)};}));
  for(const m of margins){assert.ok(Math.abs(m.left/m.em-.14)<.001);assert.ok(Math.abs(m.right/m.em-.14)<.001);}
  const before=await page.locator('#before sup').evaluateAll(nodes=>nodes.map(n=>({text:n.textContent,font:getComputedStyle(n).fontSize}))),after=await page.locator('#after sup').evaluateAll(nodes=>nodes.map(n=>({text:n.textContent,font:getComputedStyle(n).fontSize})));
  assert.deepEqual(after,before,'exponent sizes and text unchanged');
  assert.match(await page.locator('#prose').textContent(),/https:\/\/example\.org\/a\/b and 2026\/11\/28/);
  for(const width of [1200,768,390,320]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'fixture fits '+width);await page.screenshot({path:path.join(out,'inline-division-'+width+'.png'),fullPage:true});}
  assert.deepEqual(errors,[]);
  console.log('No-JavaScript presentation, unchanged text/exponents, 0.14em margins and desktop/mobile screenshots passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
