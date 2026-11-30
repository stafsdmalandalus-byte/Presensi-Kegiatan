import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterEmployeeSuggestions,
  filterActiveKegiatan,
  getKegiatanLockKey,
  generateDeterministicEventToken,
  formatWhatsAppPhone,
  buildWhatsAppTokenMessage,
  buildWhatsAppTokenUrl,
  authenticateByPin,
  getRolePermissions,
  calculateAttendanceCategoryCounts,
  formatAttendancePayload,
  convertLogsToCSV,
  calculateToleranceFromJamMulai,
  isLateAttendance,
  determineAttendanceStatus,
  getUnrecordedEmployees,
  convertUnrecordedToCSV,
  lookupEmployeeJabatan,
  formatHariTanggalIndonesia,
  buildPhotoVerificationUrl,
  formatPukulDariKegiatan,
  splitPhotoAndSignature,
  calculateReminderTimeH30,
  isWithinReminderWindowH30,
  buildUnrecordedReminderWaUrl,
  type Employee,
  type Kegiatan,
  type AkunRole,
  type AttendanceRecord,
} from './presensiLogic';

const mockLogs: AttendanceRecord[] = [
  {
    waktu: '02/11/2026 08:00 WIB',
    kegiatan: 'Rapat Koordinasi',
    idPegawai: '1201',
    nama: 'Pegawai 1',
    unit: 'Yayasan',
    statusKehadiran: 'Hadir',
    keterangan: '-',
    foto: '',
    deviceId: 'DEV-1',
  },
  {
    waktu: '02/11/2026 08:05 WIB',
    kegiatan: 'Rapat Koordinasi',
    idPegawai: '1202',
    nama: 'Pegawai 2',
    unit: 'Putra',
    statusKehadiran: 'Izin',
    keterangan: 'Ada urusan keluarga mendesak',
    foto: '',
    deviceId: 'DEV-2',
  },
  {
    waktu: '02/11/2026 08:10 WIB',
    kegiatan: 'Rapat Koordinasi',
    idPegawai: '1203',
    nama: 'Pegawai 3',
    unit: 'Putri',
    statusKehadiran: 'Sakit',
    keterangan: 'Demam tinggi',
    foto: '',
    deviceId: 'DEV-3',
  },
  {
    waktu: '02/11/2026 08:15 WIB',
    kegiatan: 'Rapat Koordinasi',
    idPegawai: '1204',
    nama: 'Pegawai 4',
    unit: 'Yayasan',
    statusKehadiran: 'Dinas Luar',
    keterangan: 'Rapat dinas di Kemenag',
    foto: '',
    deviceId: 'DEV-4',
  },
];

test('calculateAttendanceCategoryCounts: correctly tallies Hadir, Izin/Sakit, and Dinas Luar/Lainnya', () => {
  const counts = calculateAttendanceCategoryCounts(mockLogs);
  assert.equal(counts.totalHadir, 1);
  assert.equal(counts.totalIzinSakit, 2); // 1 Izin + 1 Sakit
  assert.equal(counts.totalDinasLuarLainnya, 1); // 1 Dinas Luar
  assert.equal(counts.totalAll, 4);
});

test('formatAttendancePayload: includes statusKehadiran and keterangan', () => {
  const payload = formatAttendancePayload(mockLogs[1]);
  assert.equal(payload.data[0].statusKehadiran, 'Izin');
  assert.equal(payload.data[0].keterangan, 'Ada urusan keluarga mendesak');
});

test('convertLogsToCSV: includes Status Kehadiran and Keterangan columns', () => {
  const csv = convertLogsToCSV(mockLogs);
  assert.match(csv, /Status Kehadiran,Keterangan/);
  assert.match(csv, /"Izin","Ada urusan keluarga mendesak"/);
});

test('isLateAttendance and determineAttendanceStatus: detects late attendance past batasToleransi', () => {
  // Tolerance at 08:15
  assert.equal(isLateAttendance('08:15', '08:10'), false);
  assert.equal(isLateAttendance('08:15', '08:15'), false); // exactly on tolerance
  assert.equal(isLateAttendance('08:15', '08:16'), true); // late!
  assert.equal(isLateAttendance('08:15', '09:00'), true); // late!

  // If status is Hadir
  assert.equal(determineAttendanceStatus('Hadir', '08:15', '08:10'), 'Hadir');
  assert.equal(determineAttendanceStatus('Hadir', '08:15', '08:20'), 'Hadir (Terlambat)');

  // If status is Izin or Sakit, remains unchanged even if late
  assert.equal(determineAttendanceStatus('Izin', '08:15', '08:20'), 'Izin');
  assert.equal(determineAttendanceStatus('Sakit', '08:15', '08:20'), 'Sakit');

  // Tolerance helper: 10 minutes from jamMulai
  assert.equal(calculateToleranceFromJamMulai('08:00', 10), '08:10');
  assert.equal(calculateToleranceFromJamMulai('09:00', 10), '09:10');
  assert.equal(calculateToleranceFromJamMulai('13:00', 10), '13:10');
  assert.equal(calculateToleranceFromJamMulai('08:55', 10), '09:05');
});

test('getUnrecordedEmployees and convertUnrecordedToCSV: filters employees not yet in log', () => {
  const master: Employee[] = [
    { idPegawai: '1201', nama: 'Pegawai 1', unit: 'Yayasan' },
    { idPegawai: '1202', nama: 'Pegawai 2', unit: 'Putra' },
    { idPegawai: '1205', nama: 'Pegawai 5', unit: 'Yayasan' },
    { idPegawai: '1206', nama: 'Pegawai 6', unit: 'Putri' },
  ];

  const unrecorded = getUnrecordedEmployees(master, mockLogs, 'Rapat Koordinasi');
  // Pegawai 1 and 2 are in mockLogs for 'Rapat Koordinasi'. Pegawai 5 and 6 are not.
  assert.equal(unrecorded.length, 2);
  assert.equal(unrecorded[0].idPegawai, '1205');
  assert.equal(unrecorded[1].idPegawai, '1206');

  // Filter by unit
  const yayasanOnly = getUnrecordedEmployees(master, mockLogs, 'Rapat Koordinasi', 'Yayasan');
  assert.equal(yayasanOnly.length, 1);
  assert.equal(yayasanOnly[0].idPegawai, '1205');

  // Convert to CSV
  const csv = convertUnrecordedToCSV(unrecorded, 'Rapat Koordinasi');
  assert.match(csv, /"Pegawai 5","Yayasan"/);
  assert.match(csv, /"Belum Presensi"/);
});

test('Admin Kegiatan token generation, login, and single-event access lock', () => {
  const kegiatanList: Kegiatan[] = [
    {
      idKegiatan: 'KEG-005',
      namaKegiatan: 'Koordinasi Andalus Putra (November)',
      tanggal: '2026-11-09',
      lokasi: 'Aula Lantai 3',
      status: 'Aktif',
    },
    {
      idKegiatan: 'KEG-006',
      namaKegiatan: 'Rapat Koordinasi Acara Sunatan Masal',
      tanggal: '2026-11-09',
      lokasi: 'Ruang Rapat Yayasan',
      status: 'Aktif',
    },
  ];

  const accounts: AkunRole[] = [
    { username: 'admin_sdm', pin: 'Andalus@2026', role: 'Super Admin', namaLengkap: 'Admin SDM' },
  ];

  // Generate token for KEG-005
  const token5 = generateDeterministicEventToken(kegiatanList[0]);
  assert.match(token5, /^TKN-KEG005-[A-Z0-9]{4}$/);

  // Login using the generated token
  const loggedInEventAdmin = authenticateByPin(token5, accounts, kegiatanList);
  assert.ok(loggedInEventAdmin);
  assert.equal(loggedInEventAdmin.role, 'Admin Kegiatan');
  assert.equal(loggedInEventAdmin.kegiatanTarget, 'Koordinasi Andalus Putra (November)');
  assert.equal(loggedInEventAdmin.idKegiatanTarget, 'KEG-005');

  // Permissions for Admin Kegiatan vs admin_sdm
  const eventPerms = getRolePermissions(loggedInEventAdmin.role, loggedInEventAdmin.username);
  assert.equal(eventPerms.isLockedToSingleEvent, true);
  assert.equal(eventPerms.canManageEventTokens, false);
  assert.equal(eventPerms.canAddKegiatan, false);
  assert.equal(eventPerms.canExportCSV, true);

  const sdmPerms = getRolePermissions('Super Admin', 'admin_sdm');
  assert.equal(sdmPerms.canManageEventTokens, true);
  assert.equal(sdmPerms.isLockedToSingleEvent, false);

  // Custom token override from admin_sdm
  const customMap = { 'KEG-006': 'SUNAT-2026' };
  const customLogin = authenticateByPin('SUNAT-2026', accounts, kegiatanList, customMap);
  assert.ok(customLogin);
  assert.equal(customLogin.role, 'Admin Kegiatan');
  assert.equal(customLogin.kegiatanTarget, 'Rapat Koordinasi Acara Sunatan Masal');
});

test('buildWhatsAppTokenUrl: generates wa.me link with activity name and token', () => {
  assert.equal(formatWhatsAppPhone('0812-3456-7890'), '6281234567890');
  assert.equal(formatWhatsAppPhone('+62 813 9999 0000'), '6281399990000');
  assert.equal(formatWhatsAppPhone(''), '');

  const msg = buildWhatsAppTokenMessage({
    namaKegiatan: 'Rapat Koordinasi Bulanan',
    token: 'TKN-KEG001-NIM7',
    tanggal: '2026-11-09',
    lokasi: 'Aula Utama',
  });
  assert.match(msg, /Rapat Koordinasi Bulanan/);
  assert.match(msg, /TKN-KEG001-NIM7/);

  const urlWithPhone = buildWhatsAppTokenUrl({
    namaKegiatan: 'Rapat Koordinasi Bulanan',
    token: 'TKN-KEG001-NIM7',
    phone: '081234567890',
  });
  assert.ok(urlWithPhone.startsWith('https://wa.me/6281234567890?text='));
  assert.ok(urlWithPhone.includes(encodeURIComponent('Rapat Koordinasi Bulanan')));
  assert.ok(urlWithPhone.includes(encodeURIComponent('TKN-KEG001-NIM7')));

  const urlWithoutPhone = buildWhatsAppTokenUrl({
    namaKegiatan: 'Rapat Koordinasi Bulanan',
    token: 'TKN-KEG001-NIM7',
  });
  assert.ok(urlWithoutPhone.startsWith('https://wa.me/?text='));
});

test('AIS-FRM-SEK.01.01 form helpers: Jabatan lookup, Indonesian date, and QR photo verification URL', () => {
  const master: Employee[] = [
    { idPegawai: '12013030001', nama: 'Dr. Nurdin Apud Sarbini, Lc., M.Pd.', unit: 'Yayasan Dimtaq', jabatan: 'Mudir Aam' },
    { idPegawai: '12013030004', nama: 'Sukarya', unit: 'Al-Andalus Putra', jabatan: 'Gardener' },
  ];

  assert.equal(lookupEmployeeJabatan({ idPegawai: '12013030001' }, master), 'Mudir Aam');
  assert.equal(lookupEmployeeJabatan({ nama: 'Sukarya' }, master), 'Gardener');
  assert.equal(lookupEmployeeJabatan({ nama: 'Pegawai Baru', unit: 'Al-Andalus Putri' }, master), 'Al-Andalus Putri');

  assert.equal(formatHariTanggalIndonesia('2026-11-09'), 'Senin, 09 November 2026');

  const qrUrl = buildPhotoVerificationUrl('https://presensi.netlify.app/', {
    kegiatan: 'Koordinasi Andalus Putra (November)',
    idPegawai: '12013030001',
    waktu: '09/11/2026 14:00:00 WIB',
  });
  assert.ok(qrUrl.startsWith('https://presensi.netlify.app/?verify=1&kegiatan='));
  assert.ok(qrUrl.includes('12013030001'));

  // Pukul from jamMulai without batasToleransi
  assert.equal(formatPukulDariKegiatan({ jamMulai: '08:00' }), '08:00 - Selesai WIB');
  assert.equal(formatPukulDariKegiatan({ jamMulai: '13:30' }), '13:30 - Selesai WIB');
  assert.equal(formatPukulDariKegiatan(null), '08:00 - Selesai WIB');

  // Split photo (for database) and signature (for AIS-FRM-SEK.01.01 form)
  const combined = splitPhotoAndSignature({
    foto: 'data:image/jpeg;base64,PHOTO123||TTD||data:image/png;base64,SIG456',
  });
  assert.equal(combined.photoUrl, 'data:image/jpeg;base64,PHOTO123');
  assert.equal(combined.signatureUrl, 'data:image/png;base64,SIG456');

  // H-30 minute WhatsApp reminder calculation & window check
  assert.equal(calculateReminderTimeH30('10:00', 30), '09:30');
  assert.equal(calculateReminderTimeH30('08:15', 30), '07:45');

  const winInside = isWithinReminderWindowH30('10:00', new Date(2026, 10, 10, 9, 35, 0), 30);
  assert.equal(winInside.isWithinWindow, true);
  assert.equal(winInside.remainingMinutes, 25);

  const winBefore = isWithinReminderWindowH30('10:00', new Date(2026, 10, 10, 9, 10, 0), 30);
  assert.equal(winBefore.isWithinWindow, false);

  const waRemUrl = buildUnrecordedReminderWaUrl({
    namaPegawai: 'Sukarya',
    unit: 'Al-Andalus Putra',
    namaKegiatan: 'Rapat Koordinasi Bulanan',
    batasWaktuBerakhir: '10:00',
    phone: '081299998888',
  });
  assert.ok(waRemUrl.startsWith('https://wa.me/6281299998888?text='));
  assert.ok(waRemUrl.includes(encodeURIComponent('Rapat Koordinasi Bulanan')));
});


