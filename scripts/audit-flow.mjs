/**
 * Uji ALUR BISNIS end-to-end (bukan cuma status code).
 * node scripts/audit-flow.mjs
 *
 * PERINGATAN: script ini MENULIS ke database (membuat tim, pengajuan, approval).
 * Jalankan hanya pada database sekali-pakai. Guard di bawah menolak berjalan
 * tanpa AUDIT_ALLOW_WRITE=1 supaya data pengembangan tidak rusak tanpa sengaja.
 */
const BASE = process.env.AUDIT_BASE_URL || 'http://localhost:5000/api/v1';

if (process.env.AUDIT_ALLOW_WRITE !== '1') {
  console.error(
    '\n✗ DIBATALKAN: script ini mengubah data (tim, pengajuan, approval).\n' +
      '  Backup dulu server/src/db/data.json, lalu jalankan:\n\n' +
      '    AUDIT_ALLOW_WRITE=1 node scripts/audit-flow.mjs\n'
  );
  process.exit(1);
}

const out = [];
const log = (name, ok, detail = '') => {
  out.push({ name, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' :: ' + detail : ''}`);
};

async function req(method, path, token, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json };
}
const login = (email, password = 'KoLab2026!') => req('POST', '/auth/login', null, { email, password });

(async () => {
  const admin = (await login('admin@kolab.id')).body.data;
  const dosen = (await login('dosen@kolab.id')).body.data;
  const mhs = (await login('mahasiswa@kolab.id')).body.data;
  const A = admin.access_token, D = dosen.access_token, M = mhs.access_token;

  console.log('\n=== FLOW A: Mahasiswa daftar lomba (dengan tim) ===');
  const comps = await req('GET', '/competitions', M);
  // pilih lomba yang belum diikuti
  const hist = await req('GET', `/history/${mhs.user.id}`, M);
  const joined = new Set();
  for (const k of ['upcoming', 'ongoing', 'completed']) {
    (hist.body.data.competitions[k] || []).forEach((i) => joined.add(i.competition.id));
  }
  const target = (comps.body.data || []).find((c) => !joined.has(c.id) && c.status !== 'cancelled');
  if (!target) { log('Ada lomba tersedia untuk didaftari', false, 'semua sudah diikuti'); }
  else {
    // cari 1 mahasiswa lain
    const users = await req('GET', '/users?role=mahasiswa&limit=100', M);
    const partner = (users.body.data || []).find((u) => u.id !== mhs.user.id);
    const reg = await req('POST', `/competitions/${target.id}/register`, M, {
      has_team: true, team_name: `Tim Audit ${Date.now()}`, member_ids: partner ? [partner.id] : [],
    });
    log('Daftar lomba dengan tim berhasil', reg.status === 201, `status ${reg.status} :: ${reg.body?.message || ''}`);
    const teamId = reg.body?.data?.id;

    if (teamId) {
      console.log('\n=== FLOW B: Ketua ajukan dosen (endpoint A: /teams/:id/advisor-request) ===');
      const reqA = await req('POST', `/teams/${teamId}/advisor-request`, M, { advisor_id: dosen.user.id, notes: 'Mohon bimbingan' });
      log('Ketua kirim pengajuan dosen (A)', reqA.status === 201, `status ${reqA.status} :: ${reqA.body?.message || ''}`);
      const subAId = reqA.body?.data?.id;

      if (subAId) {
        const dosenInbox = await req('GET', '/advisors/requests?status=pending', D);
        const found = (dosenInbox.body?.data || []).some((s) => s.id === subAId);
        log('Pengajuan muncul di inbox dosen', found, `inbox ${dosenInbox.body?.data?.length} item`);

        const approveA = await req('PATCH', `/advisors/requests/${subAId}`, D, { status: 'approved' });
        log('Dosen approve pengajuan (A)', approveA.status === 200, `status ${approveA.status} :: ${approveA.body?.message || ''}`);

        const teamAfter = await req('GET', `/teams/${teamId}`, M);
        const adv = (teamAfter.body?.data?.advisors || []).some((a) => a.id === dosen.user.id);
        log('Dosen tercatat sebagai pembimbing tim', adv, `advisors=${JSON.stringify((teamAfter.body?.data?.advisors || []).map(a=>a.id))}`);
      }
    }
  }

  console.log('\n=== FLOW C: Endpoint B (/advisors/request) — jalur kedua ===');
  const myTeams = await req('GET', '/teams/mine', M);
  const candidate = (myTeams.body?.data?.teams || []).find((t) => !(t.advisors || []).length && t.leader_id === mhs.user.id);
  if (candidate) {
    const reqB = await req('POST', '/advisors/request', M, { team_id: candidate.id, advisor_id: dosen.user.id, notes: 'via endpoint B' });
    log('Ketua kirim pengajuan dosen (B)', reqB.status === 201, `status ${reqB.status} :: ${reqB.body?.message || ''}`);
    const subBId = reqB.body?.data?.id;
    if (subBId) {
      const dosenInboxB = await req('GET', '/advisors/requests?status=pending', D);
      const foundB = (dosenInboxB.body?.data || []).some((s) => s.id === subBId);
      log('Pengajuan (B) muncul di inbox dosen', foundB, `inbox ${dosenInboxB.body?.data?.length} item`);

      const approveB = await req('PATCH', `/advisors/requests/${subBId}`, D, { status: 'approved' });
      log('Dosen approve pengajuan (B)', approveB.status === 200, `status ${approveB.status} :: ${approveB.body?.message || ''}`);
    }
  } else {
    log('Ada tim tanpa pembimbing untuk uji jalur B', false, 'tidak ada kandidat');
  }

  console.log('\n=== FLOW D: ESKALASI — mahasiswa approve pengajuan sendiri ===');
  // buat pengajuan baru lalu coba approve pakai token mahasiswa
  const myTeams2 = await req('GET', '/teams/mine', M);
  const t2 = (myTeams2.body?.data?.teams || []).find((t) => !(t.advisors || []).length && t.leader_id === mhs.user.id);
  if (t2) {
    const mk = await req('POST', '/advisors/request', M, { team_id: t2.id, advisor_id: dosen.user.id, notes: 'uji eskalasi' });
    const id = mk.body?.data?.id;
    if (id) {
      const selfApprove = await req('PATCH', `/advisors/requests/${id}`, M, { status: 'approved' });
      log('Mahasiswa TIDAK bisa approve pengajuan dosen sendiri', selfApprove.status === 403,
        `status ${selfApprove.status} :: ${selfApprove.body?.message || ''}`);
      if (selfApprove.status === 200) {
        const chk = await req('GET', `/teams/${t2.id}`, A);
        log('  → pembimbing tidak boleh terpasang tanpa persetujuan dosen',
          !(chk.body?.data?.advisors || []).some((a) => a.id === dosen.user.id),
          `advisors=${JSON.stringify((chk.body?.data?.advisors || []).map(a=>a.id))}`);
      }
    }
  }

  console.log('\n=== FLOW E: Solo registration → admin assign ===');
  const soloComp = (comps.body.data || []).find((c) => c.id !== target?.id);
  const users2 = await req('GET', '/users?role=mahasiswa&limit=100', M);
  const soloUser = (users2.body.data || []).find((u) => u.id !== mhs.user.id);
  // daftar solo pakai akun kedua jika ada kredensial; kalau tidak, lewati
  log('Data pendaftar solo tersedia untuk diuji', Boolean(soloUser), 'butuh akun kedua');

  console.log('\n=== FLOW F: Dosen ajukan diri → admin approve ===');
  const needing = await req('GET', '/advisors/teams-needing', D);
  const needTeam = (needing.body?.data || [])[0];
  if (needTeam) {
    const selfA = await req('POST', '/advisors/self-assign', D, { team_id: needTeam.team.id, notes: 'Saya siap membimbing' });
    log('Dosen ajukan diri ke tim', selfA.status === 201, `status ${selfA.status} :: ${selfA.body?.message || ''}`);
    const selfId = selfA.body?.data?.id;
    if (selfId) {
      const admApprove = await req('PATCH', `/submissions/${selfId}`, A, { status: 'approved', review_notes: 'ok' });
      log('Admin approve pengajuan dosen', admApprove.status === 200, `status ${admApprove.status} :: ${admApprove.body?.message || ''}`);
      const tDetail = await req('GET', `/teams/${needTeam.team.id}`, A);
      log('Dosen jadi pembimbing setelah approve admin',
        (tDetail.body?.data?.advisors || []).some((a) => a.id === dosen.user.id),
        `advisors=${JSON.stringify((tDetail.body?.data?.advisors || []).map(a=>a.id))}`);
    }
  }

  console.log('\n=== FLOW G: Dosen ajukan perubahan tim → admin approve ===');
  const dTeams = await req('GET', '/advisors/my-teams', D);
  const dt = (dTeams.body?.data || [])[0];
  if (dt) {
    const members = dt.team?.members || [];
    const target2 = members.find((m) => m.user_id !== dt.team.leader_id);
    if (target2) {
      const chg = await req('POST', `/advisors/teams/${dt.team.id}/change-request`, D, {
        change_type: 'remove_member', target_user_id: target2.user_id, description: 'Tidak aktif',
      });
      log('Dosen kirim pengajuan perubahan tim', chg.status === 201, `status ${chg.status} :: ${chg.body?.message || ''}`);
      const chgId = chg.body?.data?.id;
      if (chgId) {
        const appr = await req('PATCH', `/submissions/${chgId}`, A, { status: 'approved', review_notes: 'disetujui' });
        log('Admin approve perubahan tim', appr.status === 200, `status ${appr.status} :: ${appr.body?.message || ''}`);
        const after = await req('GET', `/teams/${dt.team.id}`, A);
        log('Anggota benar-benar terhapus dari tim',
          !(after.body?.data?.members || []).some((m) => m.user_id === target2.user_id),
          `members=${(after.body?.data?.members || []).length}`);
      }
    }
  }

  console.log('\n=== RINGKASAN FLOW ===');
  const fail = out.filter((o) => !o.ok);
  console.log(`Total ${out.length} | PASS ${out.length - fail.length} | FAIL ${fail.length}`);
  fail.forEach((f) => console.log(`  ✗ ${f.name} :: ${f.detail}`));
})();
