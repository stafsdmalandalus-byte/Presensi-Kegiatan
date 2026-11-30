/**
 * ============================================================================
 * GOOGLE APPS SCRIPT (Code.gs) - SISTEM PRESENSI KEGIATAN AL-ANDALUS
 * ============================================================================
 * PENGGANTI SHEETDB (100% GRATIS, TANPA BATAS KUOTA 500 REQUEST/BULAN)
 *
 * CARA PASANG DI GOOGLE SHEETS ANDA (HANYA 2 MENIT):
 * 1. Buka file Google Spreadsheet Presensi Anda (yang memiliki 4 tab:
 *    Master_Pegawai, Log_Presensi, Daftar_Kegiatan, Akun_Role).
 * 2. Klik menu di atas: "Ekstensi" (Extensions) -> "Apps Script".
 * 3. Hapus semua kode yang ada di layar, lalu TEMPEL (Paste) seluruh kode ini.
 * 4. Klik ikon Simpan (💾), lalu klik tombol biru "Terapkan" (Deploy) di kanan atas
 *    -> pilih "Deployment baru" (New deployment).
 * 5. Klik ikon roda gigi (⚙️) di sebelah "Pilih jenis" -> pilih "Aplikasi Web" (Web app):
 *    - Deskripsi: API Presensi Al-Andalus
 *    - Jalankan sebagai (Execute as): "Saya" (Me)
 *    - Siapa yang memiliki akses (Who has access): "Siapa saja" (Anyone)  <-- WAJIB!
 * 6. Klik "Terapkan" (Deploy), beri izin akses (Authorize access -> Advanced -> Go to project),
 *    lalu SALIN URL Aplikasi Web (berakhiran /exec).
 * 7. Tempel URL tersebut ke menu "Pengaturan Koneksi Database" di panel Admin SDM
 *    (atau ganti variabel DEFAULT_API_BASE di baris 1245 pada file index.html).
 * ============================================================================
 */

function doGet(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : '';
    var sheetName = (e && e.parameter && e.parameter.sheet) ? e.parameter.sheet : '';

    // Ambil semua 4 tab sekaligus dalam 1 request cepat (?action=getAll)
    if (action === 'getAll') {
      return jsonResponse({
        status: 'ok',
        Daftar_Kegiatan: readSheetAsObjects(ss, 'Daftar_Kegiatan'),
        Akun_Role: readSheetAsObjects(ss, 'Akun_Role'),
        Master_Pegawai: readSheetAsObjects(ss, 'Master_Pegawai'),
        Log_Presensi: readSheetAsObjects(ss, 'Log_Presensi')
      });
    }

    // Ambil 1 tab spesifik (?sheet=Nama_Tab) - Kompatibel penuh dengan format SheetDB
    var targetSheet = sheetName || 'Daftar_Kegiatan';
    var rows = readSheetAsObjects(ss, targetSheet);
    return jsonResponse(rows);
  } catch (err) {
    return jsonResponse({ error: err.toString() });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    var sheetName = payload.sheet || (e && e.parameter && e.parameter.sheet) || 'Log_Presensi';
    var action = payload.action || 'insert';
    var dataList = Array.isArray(payload.data) ? payload.data : (payload.data ? [payload.data] : []);

    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      throw new Error('Tab "' + sheetName + '" tidak ditemukan di Google Spreadsheet.');
    }

    var lastCol = sheet.getLastColumn();
    if (lastCol === 0) {
      throw new Error('Baris header (Baris 1) pada tab "' + sheetName + '" masih kosong.');
    }

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
      return String(h || '').trim();
    });

    // Mode UPSERT (Update baris jika sudah ada, atau tambah baru jika belum ada - contoh: Token Akun_Role)
    if (action === 'upsert' && payload.keyColumn && payload.keyValue && dataList.length > 0) {
      var keyColIdx = headers.indexOf(payload.keyColumn);
      var item = dataList[0];
      var rowValues = headers.map(function(h) {
        return item[h] !== undefined ? item[h] : '';
      });

      var lastRow = sheet.getLastRow();
      var updated = false;
      if (keyColIdx >= 0 && lastRow > 1) {
        var allValues = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
        for (var i = 0; i < allValues.length; i++) {
          if (String(allValues[i][keyColIdx] || '').trim().toLowerCase() === String(payload.keyValue).trim().toLowerCase()) {
            sheet.getRange(i + 2, 1, 1, lastCol).setValues([rowValues]);
            updated = true;
            break;
          }
        }
      }
      if (!updated) {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ status: 'ok', updated: updated });
    }

    // Mode INSERT (Tambah baris baru untuk Log_Presensi, Daftar_Kegiatan, Akun_Role)
    var addedCount = 0;
    for (var d = 0; d < dataList.length; d++) {
      var rowObj = dataList[d];
      var newRow = headers.map(function(h) {
        return rowObj[h] !== undefined ? rowObj[h] : '';
      });
      sheet.appendRow(newRow);
      addedCount++;
    }

    return jsonResponse({ status: 'ok', created: addedCount });
  } catch (err) {
    return jsonResponse({ error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

function readSheetAsObjects(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];

  var values = sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues();
  var headers = values[0].map(function(h) {
    return String(h || '').trim();
  });

  var result = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var obj = {};
    var hasValue = false;
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key) continue;
      var val = row[c] !== undefined ? String(row[c]) : '';
      if (val.trim() !== '') hasValue = true;
      obj[key] = val;
    }
    if (hasValue) {
      result.push(obj);
    }
  }
  return result;
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
