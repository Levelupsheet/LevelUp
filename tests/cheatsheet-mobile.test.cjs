const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('CheaTSheeT landing, dashboard, admin and auth use current brand',()=>{
 for(const p of ['src/app/start/page.tsx','src/app/dashboard/page.tsx','src/app/layout.tsx','src/components/AuthGateCard.tsx','src/app/admin/page.tsx']) {const s=read(p);assert.doesNotMatch(s,/LevelUp Pro/);assert.match(s,/CheaTSheeT/);}
 assert.match(read('public/cheatsheet-mark.svg'),/CheaTSheeT/);
});
test('mobile landing retains both entry actions and all navigation in a dedicated responsive grid',()=>{
 const page=read('src/app/start/page.tsx'), css=read('src/app/cheatsheet-mobile.css');
 assert.match(page,/className="landingNavActions"/);assert.match(page,/Guest practice/);assert.match(page,/Dashboard →/);
 assert.match(css,/grid-template-areas: "brand" "actions" "links"/);assert.match(css,/grid-template-columns: minmax\(0,1fr\)/);
 assert.match(read('src/app/layout.tsx'),/import "\.\/cheatsheet-mobile\.css"/);
});
