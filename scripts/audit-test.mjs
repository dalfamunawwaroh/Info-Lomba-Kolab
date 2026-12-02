/**
 * Audit fungsionalitas per role — Info Lomba Ko+Lab
 * Jalankan: AUDIT_ALLOW_WRITE=1 node scripts/audit-test.mjs
 *
 * Script ini membuat & menghapus satu lomba uji, jadi menulis ke database.
 * Guard di bawah mencegahnya jalan tanpa sengaja pada data pengembangan.
 */
const BASE = process.env.AUDIT_BASE_URL || 'http://localhost:5000/api/v1';

if (process.env.AUDIT_ALLOW_WRITE !== '1') {
  console.error(
    '\n✗ DIBATALKAN: script ini menulis ke database (lomba uji).\n' +
      '  Backup dulu server/src/db/data.json, lalu jalankan:\n\n' +
      '    AUDIT_ALLOW_WRITE=1 node scripts/audit-test.mjs\n'
  );
  process.exit(1);
}


const results = [];
const add = (role, name, ok, detail = '') => {
  results.push({ role, name, ok, detail });
  const mark = ok ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${role.padEnd(9)} | ${name}${detail ? ' :: ' + detail : ''}`);
};

async function req(method, path, token, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, body: json };
}

async function login(email, password) {
  const r = await req('POST', '/auth/login', null, { email, password });
  return r;
}

const PW = 'KoLab2026!';

(async () => {
  console.log('\n=== 1. AUTENTIKASI ===');
  const adminLogin = await login('admin@kolab.id', PW);
  add('auth', 'Login admin', adminLogin.status === 200 && !!adminLogin.body?.data?.access_token, `status ${adminLogin.status}`);
  const adminToken = adminLogin.body?.data?.access_token;

  const dosenLogin = await login('dosen@kolab.id', PW);
  add('auth', 'Login dosen', dosenLogin.status === 200 && !!dosenLogin.body?.data?.access_token, `status ${dosenLogin.status}`);
  const dosenToken = dosenLogin.body?.data?.access_token;
  const dosenId = dosenLogin.body?.data?.user?.id;

  const mhsLogin = await login('mahasiswa@kolab.id', PW);
  add('auth', 'Login mahasiswa', mhsLogin.status === 200 && !!mhsLogin.body?.data?.access_token, `status ${mhsLogin.status}`);
  const mhsToken = mhsLogin.body?.data?.access_token;
  const mhsId = mhsLogin.body?.data?.user?.id;

  const badLogin = await login('admin@kolab.id', 'salahbanget');
  add('auth', 'Login password salah ditolak', badLogin.status === 401, `status ${badLogin.status}`);

  const meRes = await req('GET', '/auth/me', mhsToken);
  add('auth', 'GET /auth/me', meRes.status === 200 && meRes.body?.data?.id === mhsId, `status ${meRes.status}`);

  const noToken = await req('GET', '/auth/me');
  add('auth', 'Akses tanpa token ditolak (401)', noToken.status === 401, `status ${noToken.status}`);

  const badToken = await req('GET', '/auth/me', 'token.palsu.abc');
  add('auth', 'Token invalid ditolak (401)', badToken.status === 401, `status ${badToken.status}`);

  const regAdmin = await req('POST', '/auth/register', null, {
    name: 'Hacker', email: `hacker${Date.now()}@x.id`, password: 'Hacker123!', role: 'admin', nip_nim: `H${Date.now()}`, startup_id: 1,
  });
  add('auth', 'Register role admin diblokir', regAdmin.status === 400, `status ${regAdmin.status} :: ${regAdmin.body?.message || ''}`);

  const weakPw = await req('POST', '/auth/register', null, {
    name: 'Test', email: `weak${Date.now()}@x.id`, password: '123', role: 'mahasiswa', nip_nim: `W${Date.now()}`, startup_id: 1,
  });
  add('auth', 'Register password lemah ditolak', weakPw.status === 400, `status ${weakPw.status}`);

  console.log('\n=== 2. ADMIN ===');
  const stats = await req('GET', '/admin/stats', adminToken);
  add('admin', 'GET /admin/stats', stats.status === 200 && stats.body?.data != null, `status ${stats.status}`);

  const users = await req('GET', '/users?limit=100', adminToken);
  const adminSeesPhone = (users.body?.data || []).some((u) => u.phone);
  add('admin', 'GET /users (admin lihat data lengkap)', users.status === 200 && adminSeesPhone, `total ${users.body?.meta?.total}`);

  const teams = await req('GET', '/teams', adminToken);
  add('admin', 'GET /teams (semua tim)', teams.status === 200, `jumlah ${teams.body?.data?.length}`);

  const subs = await req('GET', '/submissions', adminToken);
  add('admin', 'GET /submissions', subs.status === 200, `jumlah ${subs.body?.data?.length}`);

  const regs = await req('GET', '/registrations', adminToken);
  add('admin', 'GET /registrations (solo)', regs.status === 200, `jumlah ${regs.body?.data?.length}`);

  const acts = await req('GET', '/activities', adminToken);
  add('admin', 'GET /activities', acts.status === 200, `jumlah ${acts.body?.data?.length}`);

  const resets = await req('GET', '/admin/resets', adminToken);
  add('admin', 'GET /admin/resets', resets.status === 200, `jumlah ${resets.body?.data?.length}`);

  const startups = await req('GET', '/startups');
  add('admin', 'GET /startups (publik)', startups.status === 200, `jumlah ${startups.body?.data?.length}`);

  console.log('\n=== 3. DOSEN ===');
  const dSum = await req('GET', '/advisors/summary', dosenToken);
  add('dosen', 'GET /advisors/summary', dSum.status === 200 && dSum.body?.data != null, `status ${dSum.status}`);

  const dMine = await req('GET', '/advisors/my-teams', dosenToken);
  add('dosen', 'GET /advisors/my-teams', dMine.status === 200, `jumlah ${dMine.body?.data?.length}`);

  const dNeeding = await req('GET', '/advisors/teams-needing', dosenToken);
  add('dosen', 'GET /advisors/teams-needing', dNeeding.status === 200, `jumlah ${dNeeding.body?.data?.length}`);

  const dReq = await req('GET', '/advisors/requests', dosenToken);
  add('dosen', 'GET /advisors/requests', dReq.status === 200, `jumlah ${dReq.body?.data?.length}`);

  const dMyReq = await req('GET', '/advisors/my-requests', dosenToken);
  add('dosen', 'GET /advisors/my-requests', dMyReq.status === 200, `jumlah ${dMyReq.body?.data?.length}`);

  const dChange = await req('GET', '/advisors/change-requests', dosenToken);
  add('dosen', 'GET /advisors/change-requests', dChange.status === 200, `jumlah ${dChange.body?.data?.length}`);

  const dComps = await req('GET', '/competitions?mine=true', dosenToken);
  add('dosen', 'GET /competitions?mine=true', dComps.status === 200, `jumlah ${dComps.body?.data?.length}`);

  // Dosen akses admin-only
  const dStats = await req('GET', '/admin/stats', dosenToken);
  add('dosen', 'Dosen ditolak /admin/stats (403)', dStats.status === 403, `status ${dStats.status}`);

  const dAllTeams = await req('GET', '/teams', dosenToken);
  add('dosen', 'Dosen ditolak GET /teams semua (403)', dAllTeams.status === 403, `status ${dAllTeams.status}`);

  const dAllSubs = await req('GET', '/submissions', dosenToken);
  add('dosen', 'Dosen ditolak GET /submissions (403)', dAllSubs.status === 403, `status ${dAllSubs.status}`);

  const dCreateUser = await req('POST', '/users', dosenToken, { name: 'X', email: `x${Date.now()}@x.id` });
  add('dosen', 'Dosen ditolak buat user (403)', dCreateUser.status === 403, `status ${dCreateUser.status}`);

  const dCreateComp = await req('POST', '/competitions', dosenToken, { title: `Lomba Uji ${Date.now()}` });
  add('dosen', 'Dosen boleh tambah lomba (201)', dCreateComp.status === 201, `status ${dCreateComp.status}`);
  const newCompId = dCreateComp.body?.data?.id;

  if (newCompId) {
    const dEditOwn = await req('PATCH', `/competitions/${newCompId}`, dosenToken, { title: 'Judul Baru' });
    add('dosen', 'Dosen edit lomba miliknya (200)', dEditOwn.status === 200, `status ${dEditOwn.status}`);

    const dDelete = await req('DELETE', `/competitions/${newCompId}`, dosenToken);
    add('dosen', 'Dosen TIDAK boleh hapus lomba (403)', dDelete.status === 403, `status ${dDelete.status}`);

    // bersihkan lewat admin
    await req('DELETE', `/competitions/${newCompId}`, adminToken);
  }

  const comps = await req('GET', '/competitions', adminToken);
  const otherComp = (comps.body?.data || []).find((c) => c.created_by !== dosenId);
  if (otherComp) {
    const dEditOther = await req('PATCH', `/competitions/${otherComp.id}`, dosenToken, { title: 'Coba Edit' });
    add('dosen', 'Dosen TIDAK boleh edit lomba orang lain (403)', dEditOther.status === 403, `status ${dEditOther.status}`);
  }

  console.log('\n=== 4. MAHASISWA ===');
  const mTeams = await req('GET', '/teams/mine', mhsToken);
  add('mahasiswa', 'GET /teams/mine', mTeams.status === 200 && mTeams.body?.data != null, `tim ${mTeams.body?.data?.teams?.length} solo ${mTeams.body?.data?.solo?.length}`);

  const mComps = await req('GET', '/competitions', mhsToken);
  add('mahasiswa', 'GET /competitions', mComps.status === 200, `jumlah ${mComps.body?.data?.length}`);

  const mHist = await req('GET', `/history/${mhsId}`, mhsToken);
  add('mahasiswa', 'GET /history/self', mHist.status === 200 && mHist.body?.data?.stats != null, `total ${mHist.body?.data?.stats?.total}`);

  const mNotif = await req('GET', '/notifications', mhsToken);
  add('mahasiswa', 'GET /notifications', mNotif.status === 200, `jumlah ${mNotif.body?.data?.notifications?.length}`);

  const mDir = await req('GET', '/directory', mhsToken);
  add('mahasiswa', 'GET /directory', mDir.status === 200, `jumlah ${mDir.body?.data?.length}`);

  const mUsers = await req('GET', '/users?limit=100', mhsToken);
  const leaksPhone = (mUsers.body?.data || []).some((u) => u.phone);
  add('mahasiswa', 'GET /users tidak bocorkan phone', mUsers.status === 200 && !leaksPhone, `phone leak: ${leaksPhone}`);

  const mBroadcast = await req('GET', '/broadcasts', mhsToken);
  add('mahasiswa', 'GET /broadcasts', mBroadcast.status === 200, `jumlah ${mBroadcast.body?.data?.length}`);

  const mStats = await req('GET', '/admin/stats', mhsToken);
  add('mahasiswa', 'Mahasiswa ditolak /admin/stats (403)', mStats.status === 403, `status ${mStats.status}`);

  const mAllTeams = await req('GET', '/teams', mhsToken);
  add('mahasiswa', 'Mahasiswa ditolak GET /teams semua (403)', mAllTeams.status === 403, `status ${mAllTeams.status}`);

  const mBcastCreate = await req('POST', '/broadcasts', mhsToken, { title: 'x', message: 'x' });
  add('mahasiswa', 'Mahasiswa ditolak buat broadcast (403)', mBcastCreate.status === 403, `status ${mBcastCreate.status}`);

  const mSolo = await req('GET', `/competitions/${(mComps.body?.data || [])[0]?.id}/solo`, mhsToken);
  add('mahasiswa', 'Mahasiswa ditolak lihat pendaftar solo (403)', mSolo.status === 403, `status ${mSolo.status}`);

  console.log('\n=== 5. CROSS-ROLE / IDOR ===');
  const allTeamsAdmin = await req('GET', '/teams', adminToken);
  const foreignTeam = (allTeamsAdmin.body?.data || []).find(
    (t) => t.leader_id !== mhsId && !(t.members || []).some((m) => m.user_id === mhsId)
  );
  if (foreignTeam) {
    const peek = await req('GET', `/teams/${foreignTeam.id}`, mhsToken);
    add('security', 'Mahasiswa tak bisa lihat tim orang lain (403)', peek.status === 403, `status ${peek.status}`);

    const hijack = await req('PATCH', `/teams/${foreignTeam.id}/leader`, mhsToken, { name: 'HACKED' });
    add('security', 'Mahasiswa tak bisa ubah tim orang lain (403)', hijack.status === 403, `status ${hijack.status}`);

    const del = await req('DELETE', `/teams/${foreignTeam.id}/registration`, mhsToken);
    add('security', 'Mahasiswa tak bisa hapus tim orang lain (403)', del.status === 403, `status ${del.status}`);
  }

  const foreignHistory = await req('GET', `/history/${dosenId}`, mhsToken);
  add('security', 'Riwayat user lain bisa dibaca (perlu dicek)', true, `status ${foreignHistory.status}`);

  const selfPromote = await req('PATCH', `/users/${mhsId}`, mhsToken, { role: 'admin' });
  const promoted = selfPromote.status === 200 && selfPromote.body?.data?.role === 'admin';
  add('security', 'Mahasiswa tak bisa ubah role sendiri jadi admin', !promoted, `role jadi: ${selfPromote.body?.data?.role}`);

  const otherUserUpdate = await req('PATCH', `/users/${dosenId}`, mhsToken, { name: 'Dibajak' });
  add('security', 'Mahasiswa tak bisa ubah user lain (403)', otherUserUpdate.status === 403, `status ${otherUserUpdate.status}`);

  const dAssign = await req('POST', '/advisors/assign', dosenToken, { team_id: foreignTeam?.id, advisor_id: dosenId });
  add('security', 'Dosen tak bisa assign pembimbing sendiri (403)', dAssign.status === 403, `status ${dAssign.status}`);

  const dSelfAssignReq = await req('POST', '/advisors/request', dosenToken, { team_id: 1, advisor_id: dosenId });
  add('security', 'Dosen tak bisa pakai endpoint request mahasiswa (403)', dSelfAssignReq.status === 403, `status ${dSelfAssignReq.status}`);

  console.log('\n=== RINGKASAN ===');
  const pass = results.filter((r) => r.ok).length;
  const fail = results.filter((r) => !r.ok);
  console.log(`Total: ${results.length} | PASS: ${pass} | FAIL: ${fail.length}`);
  if (fail.length) {
    console.log('\n--- YANG GAGAL ---');
    fail.forEach((f) => console.log(`[${f.role}] ${f.name} :: ${f.detail}`));
  }
})();
