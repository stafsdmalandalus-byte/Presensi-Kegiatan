/**
 * Logic helper for Sistem Presensi Kegiatan
 * Pure functions decoupled for reliability, testing, and validation.
 */

export interface Employee {
  idPegawai: string;
  nama: string;
  unit: string;
  jabatan?: string;
}

export interface AttendanceRecord {
  waktu: string;
  kegiatan: string;
  idPegawai: string;
  nama: string;
  unit: string;
  statusKehadiran?: string;
  keterangan?: string;
  foto: string;
  deviceId: string;
}

export interface Kegiatan {
  idKegiatan: string;
  namaKegiatan: string;
  tanggal: string;
  jamMulai?: string;
  batasToleransi?: string;
  lokasi: string;
  status: string;
  tokenAkses?: string;
}

export interface AkunRole {
  username: string;
  pin: string;
  role: 'Super Admin' | 'Panitia' | 'Pimpinan' | 'Admin Kegiatan' | string;
  namaLengkap: string;
  kegiatanTarget?: string;
  idKegiatanTarget?: string;
  tokenAkses?: string;
}

export interface RolePermissions {
  canAddKegiatan: boolean;
  canResetDevice: boolean;
  canExportCSV: boolean;
  canManageEventTokens: boolean;
  isLockedToSingleEvent: boolean;
}

export interface AttendanceCategoryCounts {
  totalHadir: number;
  totalTerlambat: number;
  totalIzinSakit: number;
  totalDinasLuarLainnya: number;
  totalAll: number;
}

/**
 * Generates a deterministic or custom token for a specific event (Kegiatan).
 * E.g. for idKegiatan "KEG-005" and nama "Koordinasi Andalus Putra", generates "TKN-KEG005-84A"
 * Also respects any explicit tokenAkses stored in the Kegiatan object or custom override map.
 */
export function generateDeterministicEventToken(kegiatan: Partial<Kegiatan>, customTokensMap?: Record<string, string>): string {
  const idKeg = (kegiatan.idKegiatan || '').trim();
  const namaKeg = (kegiatan.namaKegiatan || '').trim();

  if (kegiatan.tokenAkses && String(kegiatan.tokenAkses).trim()) {
    return String(kegiatan.tokenAkses).trim();
  }
  if (customTokensMap) {
    if (idKeg && customTokensMap[idKeg]) return customTokensMap[idKeg];
    if (namaKeg && customTokensMap[namaKeg]) return customTokensMap[namaKeg];
  }

  const cleanId = idKeg.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'KEG';
  const seedStr = `${idKeg}|${namaKeg}|Andalus2026`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = ((hash << 5) - hash) + seedStr.charCodeAt(i);
    hash |= 0;
  }
  const code = Math.abs(hash).toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
  return `TKN-${cleanId}-${code}`;
}

/**
 * Normalizes an Indonesian phone number for wa.me links (e.g. "0812-3456-7890" -> "6281234567890").
 */
export function formatWhatsAppPhone(phone?: string): string {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return '62' + digits.slice(1);
  }
  if (digits.startsWith('8')) {
    return '62' + digits;
  }
  return digits;
}

/**
 * Builds the pre-filled WhatsApp message containing the activity name and Admin Kegiatan token.
 */
export function buildWhatsAppTokenMessage(params: {
  namaKegiatan: string;
  token: string;
  tanggal?: string;
  lokasi?: string;
  appUrl?: string;
}): string {
  const nama = (params.namaKegiatan || '-').trim();
  const token = (params.token || '-').trim();
  const lines = [
    `*AKSES REKAP PRESENSI KEGIATAN - AL-ANDALUS*`,
    ``,
    `Assalamu'alaikum Wr. Wb.`,
    `Berikut adalah *Kode Token Admin Kegiatan* untuk mengakses rekapan kehadiran acara Anda:`,
    ``,
    `📌 *Nama Kegiatan:* ${nama}`,
  ];
  if (params.tanggal && params.tanggal.trim() && params.tanggal.trim() !== '-') {
    lines.push(`📅 *Tanggal:* ${params.tanggal.trim()}`);
  }
  if (params.lokasi && params.lokasi.trim() && params.lokasi.trim() !== '-') {
    lines.push(`📍 *Lokasi:* ${params.lokasi.trim()}`);
  }
  lines.push(`🔑 *Kode Token:* *${token}*`);
  if (params.appUrl && params.appUrl.trim()) {
    lines.push(`🌐 *Link Aplikasi:* ${params.appUrl.trim()}`);
  }
  lines.push(
    ``,
    `*Cara Akses:*`,
    `1. Buka aplikasi Presensi Kegiatan Al-Andalus dan pilih tab *Admin / Petugas*.`,
    `2. Masukkan Kode Token *${token}* pada kolom login.`,
    `3. Anda dapat memantau daftar *Sudah Presensi*, *Belum Presensi*, dan mengunduh *Export CSV* khusus untuk kegiatan *${nama}*.`
  );
  return lines.join('\n');
}

/**
 * Builds the full https://wa.me/... URL with pre-filled message for sharing an Admin Kegiatan token.
 */
export function buildWhatsAppTokenUrl(params: {
  namaKegiatan: string;
  token: string;
  phone?: string;
  tanggal?: string;
  lokasi?: string;
  appUrl?: string;
}): string {
  const normalizedPhone = formatWhatsAppPhone(params.phone);
  const message = buildWhatsAppTokenMessage(params);
  const encodedText = encodeURIComponent(message);
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

/**
 * Filter employee suggestions based on user search query.
 * Rule: Suggestions only appear after typing at least 3 characters.
 */
export function filterEmployeeSuggestions(query: string, employees: Employee[]): Employee[] {
  const trimmed = (query || '').trim().toLowerCase();
  if (trimmed.length < 3) {
    return [];
  }
  return employees.filter(emp => {
    const namaMatch = (emp.nama || '').toLowerCase().includes(trimmed);
    const unitMatch = (emp.unit || '').toLowerCase().includes(trimmed);
    return namaMatch || unitMatch;
  });
}

/**
 * Filter list of activities that are marked as 'Aktif'.
 */
export function filterActiveKegiatan(list: Kegiatan[]): Kegiatan[] {
  return (list || []).filter(k => (k.status || '').trim().toLowerCase() === 'aktif');
}

/**
 * Generate standard localStorage key for event lock as specified: "LOCK_" + namaKegiatan
 */
export function getKegiatanLockKey(namaKegiatan: string): string {
  return `LOCK_${(namaKegiatan || '').trim()}`;
}

/**
 * Authenticates user by PIN against the Akun_Role list from SheetDB,
 * OR by Event Token (Kode Token Admin Kegiatan) generated by admin_sdm.
 */
export function authenticateByPin(
  enteredPin: string,
  accounts: AkunRole[],
  kegiatanList: Kegiatan[] = [],
  customTokensMap: Record<string, string> = {}
): AkunRole | null {
  const trimmed = (enteredPin || '').trim();
  if (!trimmed) return null;

  // 1. Check Akun_Role accounts
  const exactMatch = accounts.find(acc => String(acc.pin || '').trim() === trimmed);
  if (exactMatch) {
    // Check if this account is an Admin Kegiatan with a specific target event encoded
    if ((exactMatch.role || '').toLowerCase().startsWith('admin kegiatan:')) {
      const targetEvent = exactMatch.role.substring('admin kegiatan:'.length).trim();
      return {
        ...exactMatch,
        role: 'Admin Kegiatan',
        kegiatanTarget: exactMatch.kegiatanTarget || targetEvent,
        tokenAkses: trimmed,
      };
    }
    return exactMatch;
  }

  // Fallback for Super Admin (admin_sdm) standard pin
  if (trimmed === '123456' || trimmed.toLowerCase() === 'andalus@2026') {
    const superAdmin = accounts.find(
      acc => (acc.username || '').toLowerCase() === 'admin_sdm' || (acc.role || '').toLowerCase() === 'super admin'
    );
    if (superAdmin) return superAdmin;
  }

  // 2. Check Event Token (Token Admin Kegiatan) against daftarKegiatan
  for (const keg of kegiatanList) {
    const expectedToken = generateDeterministicEventToken(keg, customTokensMap);
    if (expectedToken.toLowerCase() === trimmed.toLowerCase()) {
      return {
        username: `token_${(keg.idKegiatan || 'keg').toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        pin: expectedToken,
        role: 'Admin Kegiatan',
        namaLengkap: `Admin Kegiatan: ${keg.namaKegiatan}`,
        kegiatanTarget: keg.namaKegiatan,
        idKegiatanTarget: keg.idKegiatan,
        tokenAkses: expectedToken,
      };
    }
  }

  return null;
}

/**
 * Calculates UI capabilities according to Role specification:
 * - Super Admin (admin_sdm): Buat & kelola Token Admin Kegiatan, tambah kegiatan baru, filter semua kegiatan, Export CSV, Reset Kunci Device.
 * - Panitia: Tambah kegiatan baru, filter rekap, Export CSV.
 * - Pimpinan: Hanya filter kegiatan, total hadir, tabel rekap.
 * - Admin Kegiatan (via Kode Token): Hanya bisa mengakses rekapan (Sudah & Belum Presensi) dan Export CSV untuk 1 kegiatan miliknya saja.
 */
export function getRolePermissions(role: string, username?: string): RolePermissions {
  const r = (role || '').trim().toLowerCase();
  const u = (username || '').trim().toLowerCase();
  const isAdminSdm = r === 'super admin' || u === 'admin_sdm' || u === 'admin sdm';

  if (isAdminSdm) {
    return {
      canAddKegiatan: true,
      canResetDevice: true,
      canExportCSV: true,
      canManageEventTokens: true,
      isLockedToSingleEvent: false,
    };
  }
  if (r === 'panitia') {
    return {
      canAddKegiatan: true,
      canResetDevice: false,
      canExportCSV: true,
      canManageEventTokens: false,
      isLockedToSingleEvent: false,
    };
  }
  if (r === 'admin kegiatan') {
    return {
      canAddKegiatan: false,
      canResetDevice: false,
      canExportCSV: true,
      canManageEventTokens: false,
      isLockedToSingleEvent: true,
    };
  }
  if (r === 'pimpinan') {
    return {
      canAddKegiatan: false,
      canResetDevice: false,
      canExportCSV: false,
      canManageEventTokens: false,
      isLockedToSingleEvent: false,
    };
  }
  return {
    canAddKegiatan: false,
    canResetDevice: false,
    canExportCSV: false,
    canManageEventTokens: false,
    isLockedToSingleEvent: false,
  };
}

/**
 * Calculates breakdown counts for attendance categories:
 * - Hadir
 * - Izin / Sakit
 * - Dinas Luar / Lainnya
 */
export function calculateAttendanceCategoryCounts(records: Array<Partial<AttendanceRecord>>): AttendanceCategoryCounts {
  let totalHadir = 0;
  let totalTerlambat = 0;
  let totalIzinSakit = 0;
  let totalDinasLuarLainnya = 0;

  for (const r of records) {
    const status = (r.statusKehadiran || '').trim().toLowerCase();
    if (!status || status.includes('hadir')) {
      totalHadir++;
      if (status.includes('terlambat')) {
        totalTerlambat++;
      }
    } else if (status === 'izin' || status === 'sakit') {
      totalIzinSakit++;
    } else {
      totalDinasLuarLainnya++;
    }
  }

  return {
    totalHadir,
    totalTerlambat,
    totalIzinSakit,
    totalDinasLuarLainnya,
    totalAll: records.length,
  };
}

/**
 * Generates a consistent hash string from fingerprint dictionary.
 */
export function generateFingerprintHash(components: Record<string, string | number>): string {
  const raw = Object.keys(components)
    .sort()
    .map(key => `${key}:${components[key]}`)
    .join('|');
  
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    const char = raw.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  const hex = Math.abs(hash).toString(16).padStart(8, '0');
  return `DEV-${hex.toUpperCase()}`;
}

/**
 * Checks if a device or employee has already checked in for the specific activity.
 */
export function checkAttendanceAllowed(params: {
  deviceId: string;
  idPegawai: string;
  nama: string;
  kegiatan: string;
  existingLogs: Array<Partial<AttendanceRecord>>;
  localLockStatus?: boolean;
}): { allowed: boolean; reason?: string; matchedRecord?: Partial<AttendanceRecord> } {
  const { deviceId, idPegawai, nama, kegiatan, existingLogs, localLockStatus } = params;

  if (localLockStatus) {
    return {
      allowed: false,
      reason: `Perangkat ini sudah mencatat kehadiran untuk kegiatan "${kegiatan}" (Tersimpan di Penyimpanan Perangkat).`,
    };
  }

  const targetKegiatan = (kegiatan || '').trim().toLowerCase();

  for (const log of existingLogs) {
    const logKegiatan = (log.kegiatan || '').trim().toLowerCase();
    if (logKegiatan === targetKegiatan) {
      if (log.deviceId && log.deviceId.trim() === deviceId.trim()) {
        return {
          allowed: false,
          reason: `Perangkat ini (${deviceId}) sudah digunakan untuk absen kegiatan "${kegiatan}" oleh ${log.nama || 'pegawai lain'}.`,
          matchedRecord: log,
        };
      }
      if (idPegawai && log.idPegawai && log.idPegawai.trim() === idPegawai.trim()) {
        return {
          allowed: false,
          reason: `Pegawai dengan ID ${idPegawai} (${nama}) sudah tercatat hadir pada kegiatan "${kegiatan}".`,
          matchedRecord: log,
        };
      }
      if (nama && log.nama && log.nama.trim().toLowerCase() === nama.trim().toLowerCase()) {
        return {
          allowed: false,
          reason: `Pegawai atas nama "${nama}" sudah tercatat hadir pada kegiatan "${kegiatan}".`,
          matchedRecord: log,
        };
      }
    }
  }

  return { allowed: true };
}

/**
 * Prepares the payload for SheetDB POST request in format { data: [rowData] }
 * Includes new statusKehadiran and keterangan columns
 */
export function formatAttendancePayload(record: AttendanceRecord): { data: AttendanceRecord[] } {
  return {
    data: [
      {
        waktu: record.waktu,
        kegiatan: record.kegiatan,
        idPegawai: record.idPegawai,
        nama: record.nama,
        unit: record.unit,
        statusKehadiran: record.statusKehadiran || 'Hadir',
        keterangan: record.keterangan || '-',
        foto: record.foto || '',
        deviceId: record.deviceId,
      },
    ],
  };
}

/**
 * Converts log list to CSV format for download including statusKehadiran and keterangan
 */
export function convertLogsToCSV(logs: Array<Partial<AttendanceRecord>>): string {
  const headers = ['No', 'Waktu', 'Kegiatan', 'ID Pegawai', 'Nama', 'Unit', 'Status Kehadiran', 'Keterangan', 'Device ID'];
  const rows = logs.map((log, index) => {
    return [
      (index + 1).toString(),
      `"${(log.waktu || '').replace(/"/g, '""')}"`,
      `"${(log.kegiatan || '').replace(/"/g, '""')}"`,
      `"${(log.idPegawai || '').replace(/"/g, '""')}"`,
      `"${(log.nama || '').replace(/"/g, '""')}"`,
      `"${(log.unit || '').replace(/"/g, '""')}"`,
      `"${(log.statusKehadiran || 'Hadir').replace(/"/g, '""')}"`,
      `"${(log.keterangan || '-').replace(/"/g, '""')}"`,
      `"${(log.deviceId || '').replace(/"/g, '""')}"`,
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
}

/**
 * Calculates tolerance limit time (default 10 minutes) from start time ("HH:mm")
 */
export function calculateToleranceFromJamMulai(jamMulai?: string | null, toleranceMinutes: number = 10): string {
  if (!jamMulai) return '08:10';
  const parts = String(jamMulai).replace('.', ':').split(':');
  if (parts.length < 2) return '08:10';
  let h = parseInt(parts[0], 10);
  let m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return '08:10';
  m += toleranceMinutes;
  h = (h + Math.floor(m / 60)) % 24;
  m = m % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Parses tolerance time string ("HH:mm", "HH.mm", "HH:mm:ss") and checks if
 * checkTime is past the tolerance limit.
 */
export function isLateAttendance(batasToleransi?: string | null, checkTime?: string | Date): boolean {
  if (!batasToleransi) return false;
  const tolTrimmed = String(batasToleransi).trim();
  if (!tolTrimmed || tolTrimmed === '-' || tolTrimmed === '00:00') return false;

  const parts = tolTrimmed.replace('.', ':').split(':');
  if (parts.length < 2) return false;
  const tolH = parseInt(parts[0], 10);
  const tolM = parseInt(parts[1], 10);
  if (isNaN(tolH) || isNaN(tolM)) return false;
  const tolMinutes = tolH * 60 + tolM;

  let checkMinutes: number;
  if (!checkTime) {
    const now = new Date();
    checkMinutes = now.getHours() * 60 + now.getMinutes();
  } else if (checkTime instanceof Date) {
    checkMinutes = checkTime.getHours() * 60 + checkTime.getMinutes();
  } else {
    // string checkTime
    const timeStr = String(checkTime).trim();
    // Match either HH:mm or within a date string
    const match = timeStr.match(/(\d{1,2})[:.](\d{2})/);
    if (match) {
      checkMinutes = parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
    } else {
      const parsedDate = new Date(timeStr);
      if (!isNaN(parsedDate.getTime())) {
        checkMinutes = parsedDate.getHours() * 60 + parsedDate.getMinutes();
      } else {
        return false;
      }
    }
  }

  return checkMinutes > tolMinutes;
}

/**
 * Determines final attendance status string based on chosenStatus and batasToleransi.
 */
export function determineAttendanceStatus(
  chosenStatus: string,
  batasToleransi?: string | null,
  checkTime?: string | Date
): string {
  const normalized = (chosenStatus || 'Hadir').trim();
  if (normalized.toLowerCase() === 'hadir') {
    if (isLateAttendance(batasToleransi, checkTime)) {
      return 'Hadir (Terlambat)';
    }
    return 'Hadir';
  }
  return normalized;
}

/**
 * Compares masterPegawai with attendance logs for the specified activity
 * and returns the list of employees who have NOT yet checked in.
 */
export function getUnrecordedEmployees(
  masterPegawai: Employee[],
  logPresensi: Array<Partial<AttendanceRecord>>,
  eventName: string,
  unitFilter?: string,
  searchQuery?: string
): Employee[] {
  const targetKegiatan = (eventName || '').trim().toLowerCase();

  // Set of attended employee identifiers
  const attendedIds = new Set<string>();
  const attendedNames = new Set<string>();

  for (const log of logPresensi) {
    const logKegiatan = (log.kegiatan || '').trim().toLowerCase();
    // If targetKegiatan is specified, match it. If empty, compare all.
    if (!targetKegiatan || logKegiatan === targetKegiatan) {
      if (log.idPegawai) attendedIds.add(String(log.idPegawai).trim().toLowerCase());
      if (log.nama) attendedNames.add(String(log.nama).trim().toLowerCase());
    }
  }

  const unrecorded = (masterPegawai || []).filter(emp => {
    const empId = String(emp.idPegawai || '').trim().toLowerCase();
    const empNama = String(emp.nama || '').trim().toLowerCase();

    const isAttended = (empId && attendedIds.has(empId)) || (empNama && attendedNames.has(empNama));
    return !isAttended;
  });

  // Filter by Unit
  const filteredByUnit =
    unitFilter && unitFilter.trim().toUpperCase() !== 'SEMUA' && unitFilter.trim() !== ''
      ? unrecorded.filter(emp => (emp.unit || '').trim().toLowerCase() === unitFilter.trim().toLowerCase())
      : unrecorded;

  // Filter by search query
  if (!searchQuery || !searchQuery.trim()) {
    return filteredByUnit;
  }

  const q = searchQuery.trim().toLowerCase();
  return filteredByUnit.filter(emp => {
    const matchNama = (emp.nama || '').toLowerCase().includes(q);
    const matchUnit = (emp.unit || '').toLowerCase().includes(q);
    const matchId = (emp.idPegawai || '').toLowerCase().includes(q);
    const matchJabatan = (emp.jabatan || '').toLowerCase().includes(q);
    return matchNama || matchUnit || matchId || matchJabatan;
  });
}

/**
 * Generates CSV string for unrecorded employees.
 */
export function convertUnrecordedToCSV(employees: Employee[], eventName: string): string {
  const headers = ['No', 'ID Pegawai', 'Nama Pegawai', 'Unit', 'Jabatan', 'Kegiatan', 'Status Kehadiran'];
  const rows = employees.map((emp, index) => {
    return [
      (index + 1).toString(),
      `"${(emp.idPegawai || '').replace(/"/g, '""')}"`,
      `"${(emp.nama || '').replace(/"/g, '""')}"`,
      `"${(emp.unit || '').replace(/"/g, '""')}"`,
      `"${(emp.jabatan || '-').replace(/"/g, '""')}"`,
      `"${(eventName || '-').replace(/"/g, '""')}"`,
      `"Belum Presensi"`,
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
}

/**
 * Automatically looks up an employee's Jabatan from Master_Pegawai by idPegawai or nama.
 * Falls back to unit if jabatan is empty.
 */
export function lookupEmployeeJabatan(
  record: { idPegawai?: string; nama?: string; unit?: string; jabatan?: string },
  masterPegawai: Employee[]
): string {
  if (record.jabatan && record.jabatan.trim() && record.jabatan.trim() !== '-') {
    return record.jabatan.trim();
  }
  const recId = String(record.idPegawai || '').trim().toLowerCase();
  const recNama = String(record.nama || '').trim().toLowerCase();

  const matched = (masterPegawai || []).find(emp => {
    const empId = String(emp.idPegawai || '').trim().toLowerCase();
    const empNama = String(emp.nama || '').trim().toLowerCase();
    return (recId && empId === recId) || (recNama && empNama === recNama);
  });

  if (matched && matched.jabatan && matched.jabatan.trim()) {
    return matched.jabatan.trim();
  }
  return (record.unit || (matched && matched.unit) || '-').trim();
}

/**
 * Formats YYYY-MM-DD date string into Indonesian Day & Date (e.g., "Senin, 09 November 2026")
 * for the AIS-FRM-SEK.01.01 official form.
 */
export function formatHariTanggalIndonesia(dateStr?: string): string {
  const raw = String(dateStr || '').trim();
  if (!raw || raw === '-') return '-';
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return raw;

  const year = parseInt(match[1], 10);
  const monthIdx = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  const dateObj = new Date(year, monthIdx, day);
  if (isNaN(dateObj.getTime())) return raw;

  const days = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const dayName = days[dateObj.getDay()] || '';
  const monthName = months[monthIdx] || '';
  return `${dayName}, ${String(day).padStart(2, '0')} ${monthName} ${year}`;
}

/**
 * Builds the verification URL encoded into the QR code in the TANDA TANGAN column
 * so scanning the QR opens the attendance photo proof directly.
 */
export function buildPhotoVerificationUrl(
  baseAppUrl: string,
  record: { kegiatan?: string; idPegawai?: string; nama?: string; waktu?: string }
): string {
  const cleanBase = String(baseAppUrl || 'https://presensi-alandalus.app').split('?')[0];
  const keg = encodeURIComponent(String(record.kegiatan || '').trim());
  const id = encodeURIComponent(String(record.idPegawai || record.nama || '').trim());
  const t = encodeURIComponent(String(record.waktu || '').trim());
  return `${cleanBase}?verify=1&kegiatan=${keg}&id=${id}&t=${t}`;
}

/**
 * Formats the Pukul string for AIS-FRM-SEK.01.01 from the activity's jamMulai
 * without including batasToleransi (e.g. "08:00 - Selesai WIB").
 */
export function formatPukulDariKegiatan(keg?: { jamMulai?: string; waktuMulai?: string } | null): string {
  const rawJam = keg && (keg.jamMulai || keg.waktuMulai) ? String(keg.jamMulai || keg.waktuMulai).trim() : '';
  const jam = rawJam || '08:00';
  return `${jam} - Selesai WIB`;
}

/**
 * Splits a combined foto||TTD||signature string from Log_Presensi into separate
 * photoUrl (for database verification) and signatureUrl (for AIS-FRM-SEK.01.01 report).
 */
export function splitPhotoAndSignature(row?: { foto?: string; tandaTangan?: string } | null): {
  photoUrl: string;
  signatureUrl: string;
} {
  if (!row) return { photoUrl: '', signatureUrl: '' };
  const rawFoto = String(row.foto || '').trim();
  let photoUrl = rawFoto;
  let signatureUrl = String(row.tandaTangan || '').trim();
  if (rawFoto.includes('||TTD||')) {
    const parts = rawFoto.split('||TTD||');
    photoUrl = parts[0] || '';
    if (!signatureUrl && parts[1]) {
      signatureUrl = parts[1];
    }
  }
  return { photoUrl, signatureUrl };
}

/**
 * Calculates the H-30 minute notification time (HH:mm) before an activity's end time (batasWaktuBerakhir).
 */
export function calculateReminderTimeH30(endTimeHHmm?: string | null, minutesBefore = 30): string {
  const clean = String(endTimeHHmm || '10:00').trim().replace('.', ':');
  const parts = clean.split(':');
  if (parts.length < 2) return '09:30';
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return '09:30';

  let totalMinutes = h * 60 + m - minutesBefore;
  if (totalMinutes < 0) {
    totalMinutes += 24 * 60;
  }
  const outH = Math.floor(totalMinutes / 60) % 24;
  const outM = totalMinutes % 60;
  return `${String(outH).padStart(2, '0')}:${String(outM).padStart(2, '0')}`;
}

/**
 * Checks whether the current time falls within the 30-minute window before the activity ends.
 */
export function isWithinReminderWindowH30(
  endTimeHHmm?: string | null,
  nowDate: Date = new Date(),
  minutesBefore = 30
): {
  isWithinWindow: boolean;
  reminderTimeHHmm: string;
  endTimeHHmm: string;
  remainingMinutes: number;
} {
  const cleanEnd = String(endTimeHHmm || '10:00').trim().replace('.', ':');
  const reminderTimeHHmm = calculateReminderTimeH30(cleanEnd, minutesBefore);
  const parts = cleanEnd.split(':');
  const endH = parseInt(parts[0] || '10', 10);
  const endM = parseInt(parts[1] || '0', 10);

  const endTotal = (isNaN(endH) ? 10 : endH) * 60 + (isNaN(endM) ? 0 : endM);
  const nowTotal = nowDate.getHours() * 60 + nowDate.getMinutes();
  const remainingMinutes = endTotal - nowTotal;

  const isWithinWindow = remainingMinutes >= 0 && remainingMinutes <= minutesBefore;
  return {
    isWithinWindow,
    reminderTimeHHmm,
    endTimeHHmm: cleanEnd,
    remainingMinutes,
  };
}

/**
 * Builds the WhatsApp reminder message for an employee who has not checked in 30 minutes before the activity ends.
 */
export function buildUnrecordedReminderWaMessage(params: {
  namaPegawai: string;
  unit?: string;
  namaKegiatan: string;
  batasWaktuBerakhir: string;
  lokasi?: string;
  appUrl?: string;
}): string {
  const { namaPegawai, unit, namaKegiatan, batasWaktuBerakhir, lokasi, appUrl } = params;
  const lines = [
    `Assalamu'alaikum Wr. Wb.`,
    `Yth. Ustadz/Ustadzah *${(namaPegawai || '').trim()}*${unit ? ` (${unit.trim()})` : ''},`,
    ``,
    `Mengingatkan dengan hormat bahwa Anda tercatat *belum melakukan presensi kehadiran* pada kegiatan:`,
    `📌 *Nama Kegiatan:* ${(namaKegiatan || '').trim()}`,
  ];
  if (lokasi && lokasi.trim() && lokasi.trim() !== '-') {
    lines.push(`📍 *Lokasi:* ${lokasi.trim()}`);
  }
  lines.push(`⏰ *Batas Akhir Presensi:* ${(batasWaktuBerakhir || '10:00').trim()} WIB *(30 menit sebelum kegiatan berakhir)*`);
  lines.push(``);
  lines.push(`Mohon segera mengisi presensi beserta foto bukti & tanda tangan digital melalui tautan aplikasi berikut:`);
  if (appUrl && appUrl.trim()) {
    lines.push(appUrl.trim());
  }
  lines.push(``);
  lines.push(`_Sistem Presensi Terpadu - Pesantren Islam Internasional Al-Andalus_`);
  return lines.join('\n');
}

/**
 * Builds the full wa.me URL for an unrecorded employee reminder.
 */
export function buildUnrecordedReminderWaUrl(params: {
  namaPegawai: string;
  unit?: string;
  namaKegiatan: string;
  batasWaktuBerakhir: string;
  lokasi?: string;
  phone?: string;
  appUrl?: string;
}): string {
  const cleanPhone = formatWhatsAppPhone(params.phone);
  const message = buildUnrecordedReminderWaMessage(params);
  const encodedText = encodeURIComponent(message);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}
