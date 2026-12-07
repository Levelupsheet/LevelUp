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
    assert.equal((await handler[method](new Request('https://fixture.invalid'))).status,410);
  }
});

test('absent Google configuration returns an unavailable state without creating a login flow', async () => {
  const before = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET };
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  try {
    const route = load('../src/app/api/auth/google/start/route.ts', {
      crypto: { randomBytes: () => assert.fail('should not create state') },
      'next/server': {},
      '@/lib/auth/google': {},
      '@/lib/auth/session': {}
    });
    const result = await route.GET(new Request('https://fixture.invalid'));
    assert.equal(result.status, 503);
  } finally {
    if (before.id !== undefined) process.env.GOOGLE_CLIENT_ID = before.id;
    if (before.secret !== undefined) process.env.GOOGLE_CLIENT_SECRET = before.secret;
  }
});
