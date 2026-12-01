const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');

function load(file, dependencies) {
  const source = fs.readFileSync(require.resolve(file), 'utf8');
  const unit = new Module(file);
  unit.require = name => {
    if (!(name in dependencies)) throw Error('Unexpected dependency ' + name);
    return dependencies[name];
  };
  unit._compile(ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, file);
  return unit.exports;
}
test('account-scoped handlers require a session and use its subject', async () => {
  let user = null;
  const auth = load('../src/app/api/_lib/authUser.ts', {
    './prisma': {}, '@/lib/auth/session': {getSessionUser:async()=>user}
  });
  const req = new Request('https://fixture.invalid');
  assert.equal(await auth.getRequestUserId(req), null);
  user = {id:'fixture-user'};
  assert.equal(await auth.getRequestUserId(req), user.id);
});
test('public free-entry creation and redemption stop before persistence', async () => {
  const mock = {'@/lib/adminAuth':{requireAdminSession:async()=>null}, '@/lib/auth/session':{}, '@/lib/prisma':{}, '@/lib/raffle':{}};
  for(const [file,method] of [['route.ts','POST'],['verify/route.ts','GET']]){
    const handler=load('../src/app/api/sweepstakes/free-entry/'+file,mock);
    assert.equal((await handler[method](new Request('https://fixture.invalid'))).status,403);
  }
});
