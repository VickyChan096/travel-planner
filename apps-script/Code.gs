/**
 * 旅行規劃 App 的試算表後端
 *
 * 「旅行」分頁是總清單，每列代表一趟旅行。每趟旅行都有自己的一組分頁（總覽、交通票券、行程、記帳、清單等）。
 * 主人的通行碼可以管理所有旅行；每趟旅行的邀請碼只能看到並編輯那一趟。
 *
 * 下面這行讓腳本只能存取「這一份」試算表，不會要求存取你的其他檔案，請勿刪除。
 * @OnlyCurrentDoc
 */

const API_VERSION = 9;
const PASSCODE_KEY = 'PASSCODE';
const CODE_LENGTH = 12; // 通行碼和邀請碼的長度，不含連字號
const MAX_TEXT = 5000;
const OVERVIEW_SHEET = '總覽';
const EXPAND_ROW = 7; // 總覽分頁中「展開分頁」核取方塊的列
const TAB_COLORS = ['#1f7766', '#d97706', '#2563eb', '#be185d', '#7c3aed', '#4d7c0f', '#b91c1c', '#0e7490'];
const SHORT_MAP_URL = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|share\.google)\//i; // Google 地圖分享出來的短網址
const LOCATE_LIMIT = 10; // 每次讀取最多查詢幾個座標，避免等太久

// type：text、date、time、number、bool、choice、url、auto（由腳本維護，不接受外部寫入）
// sheetOnly：只在試算表使用，不傳給 App
// addLater：後來才增加的欄位，舊的清單會自動補上
const TRIPS = {
  sheet: '旅行',
  headerRow: 1,
  required: 'name',
  columns: [
    { title: '名稱', key: 'name', type: 'text', width: 200 },
    { title: '詳細資料', key: 'link', type: 'auto', width: 110 },
    { title: '展開', key: 'expanded', type: 'bool', width: 60, sheetOnly: true },
    { title: '狀態', key: 'status', type: 'auto', width: 100 },
    { title: '邀請碼', key: 'inviteCode', type: 'auto', width: 150 },
    { title: '開始日期', key: 'startDate', type: 'date', width: 100 },
    { title: '結束日期', key: 'endDate', type: 'date', width: 100 },
    { title: '目的地', key: 'destination', type: 'text', width: 140 },
    { title: '旅伴（用逗號分隔）', key: 'members', type: 'text', width: 180 },
    { title: '當地幣別', key: 'currency', type: 'text', width: 80, fallback: 'TWD' },
    { title: '自己的幣別', key: 'homeCurrency', type: 'text', width: 90, fallback: 'TWD' },
    { title: '當地時區', key: 'timezone', type: 'text', width: 130, fallback: 'Asia/Taipei' },
    { title: '封面圖片網址', key: 'cover', type: 'url', width: 160 },
    { title: '座標', key: 'location', type: 'text', width: 150, addLater: true },
    { title: '代表色', key: 'color', type: 'text', width: 80, addLater: true },
    { title: '總花費', key: 'spent', type: 'auto', width: 90 },
    { title: '封存', key: 'archived', type: 'bool', width: 60 },
    { title: 'ID', key: 'id', type: 'auto', hidden: true },
    { title: '分頁 ID', key: 'tabs', type: 'auto', hidden: true },
    { title: '已同步內容', key: 'synced', type: 'auto', hidden: true },
    { title: '目的地緯度', key: 'lat', type: 'auto', hidden: true, addLater: true },
    { title: '目的地經度', key: 'lng', type: 'auto', hidden: true, addLater: true },
    { title: '目的地座標依據', key: 'locatedBy', type: 'auto', hidden: true, addLater: true }
  ]
};

const IMPORT_TABLES = ['days', 'spots', 'tickets']; // 行程檔只能更動這些分頁，不會碰到記帳和清單

// 每趟旅行的分頁，實際名稱會加上旅行名稱，例如「桃園兩日遊-行程」
const TABLES = {
  tickets: {
    sheet: '交通票券',
    headerRow: 1,
    required: 'from',
    columns: [
      { title: '日期', key: 'date', type: 'date', width: 100 },
      { title: '交通工具', key: 'type', type: 'choice', width: 90, options: ['高鐵', '台鐵', '客運', '飛機', '出租車', '船', '其他'], fallback: '高鐵' },
      { title: '行程', key: 'kind', type: 'choice', width: 70, options: ['去程', '回程', '轉乘'], fallback: '去程' },
      { title: '公司', key: 'company', type: 'text', width: 120 },
      { title: '車次或航班號碼', key: 'number', type: 'text', width: 120 },
      { title: '出發地', key: 'from', type: 'text', width: 150 },
      { title: '目的地', key: 'to', type: 'text', width: 150 },
      { title: '出發', key: 'departure', type: 'time', width: 60 },
      { title: '抵達', key: 'arrival', type: 'time', width: 60 },
      { title: '所需時間（可不填）', key: 'duration', type: 'text', width: 140 },
      { title: 'ID', key: 'id', type: 'auto', hidden: true }
    ]
  },
  days: {
    sheet: '每日主題',
    headerRow: 1,
    required: 'date',
    columns: [
      { title: '日期', key: 'date', type: 'date', width: 100 },
      { title: '主題', key: 'theme', type: 'text', width: 480 },
      { title: 'ID', key: 'id', type: 'auto', hidden: true }
    ]
  },
  spots: {
    sheet: '行程',
    headerRow: 1,
    required: 'name',
    columns: [
      { title: '日期', key: 'date', type: 'date', width: 100 },
      { title: '開始', key: 'start', type: 'time', width: 60 },
      { title: '結束', key: 'end', type: 'time', width: 60 },
      { title: '地點或活動', key: 'name', type: 'text', width: 220 },
      { title: '類別', key: 'category', type: 'choice', width: 80, options: ['景點', '餐廳', '購物', '住宿', '交通', '航班', '其他'], fallback: '景點' },
      { title: '狀態', key: 'status', type: 'choice', width: 70, options: ['確定', '備案'], fallback: '確定' },
      { title: '地址', key: 'address', type: 'text', width: 220 },
      { title: 'Google Maps 連結', key: 'mapUrl', type: 'url', width: 180 },
      { title: '終點位置', key: 'endPlace', type: 'text', width: 180, addLater: true },
      { title: '交通方式', key: 'transport', type: 'text', width: 200 },
      { title: '到下一站（分鐘）', key: 'travelMinutes', type: 'number', width: 130 },
      { title: '說明', key: 'description', type: 'text', width: 280 },
      { title: '相關連結', key: 'links', type: 'text', width: 220, addLater: true }, // 一行一個，寫成「名稱：網址」
      { title: '圖片網址', key: 'image', type: 'url', width: 160 },
      { title: 'ID', key: 'id', type: 'auto', hidden: true },
      { title: '緯度', key: 'lat', type: 'auto', hidden: true },
      { title: '經度', key: 'lng', type: 'auto', hidden: true },
      { title: '座標依據', key: 'locatedBy', type: 'auto', hidden: true },
      { title: '終點緯度', key: 'endLat', type: 'auto', hidden: true, addLater: true },
      { title: '終點經度', key: 'endLng', type: 'auto', hidden: true, addLater: true },
      { title: '終點座標依據', key: 'endLocatedBy', type: 'auto', hidden: true, addLater: true }
    ]
  },
  expenses: {
    sheet: '記帳',
    headerRow: 1,
    required: 'item',
    columns: [
      { title: '日期', key: 'date', type: 'date', width: 100 },
      { title: '項目', key: 'item', type: 'text', width: 220 },
      { title: '金額', key: 'amount', type: 'number', width: 90 },
      { title: '幣別', key: 'currency', type: 'text', width: 70 },
      { title: '匯率（換成自己的幣別）', key: 'rate', type: 'number', width: 170 },
      { title: '類別', key: 'category', type: 'choice', width: 80, options: ['餐飲', '交通', '購物', '門票', '住宿', '其他'], fallback: '其他' },
      { title: '付款人', key: 'paidBy', type: 'text', width: 90 },
      { title: '分攤的人（用逗號分隔）', key: 'splitWith', type: 'text', width: 170 },
      { title: '支付方式', key: 'payment', type: 'choice', width: 90, options: ['現金', '信用卡', '交通卡', '行動支付'], fallback: '現金' },
      { title: '備註', key: 'note', type: 'text', width: 220 },
      { title: 'ID', key: 'id', type: 'auto', hidden: true }
    ]
  },
  checklist: {
    sheet: '清單',
    headerRow: 1,
    required: 'title',
    columns: [
      { title: '類型', key: 'kind', type: 'choice', width: 70, options: ['待辦', '行李'], fallback: '待辦' },
      { title: '項目', key: 'title', type: 'text', width: 260 },
      { title: '分類', key: 'category', type: 'text', width: 110 },
      { title: '負責人', key: 'owner', type: 'text', width: 90 },
      { title: '期限', key: 'dueDate', type: 'date', width: 100 },
      { title: '重要', key: 'important', type: 'bool', width: 60 },
      { title: '完成', key: 'done', type: 'bool', width: 60 },
      { title: 'ID', key: 'id', type: 'auto', hidden: true }
    ]
  },
  links: {
    sheet: '連結',
    headerRow: 1,
    required: 'title',
    columns: [
      { title: '名稱', key: 'title', type: 'text', width: 220 },
      { title: '網址', key: 'url', type: 'url', width: 320 },
      { title: '類型', key: 'kind', type: 'choice', width: 80, options: ['網站', '地圖', '文件'], fallback: '網站' },
      { title: 'ID', key: 'id', type: 'auto', hidden: true }
    ]
  }
};

// ---------- 試算表選單 ----------

function onOpen() {
  SpreadsheetApp.getUi().createMenu('旅行 App')
    .addItem('1. 建立旅行清單', 'setup')
    .addItem('2. 顯示通行碼', 'showPasscode')
    .addSeparator()
    .addItem('更新旅行清單', 'refreshTrips')
    .addItem('更換通行碼', 'resetPasscode')
    .addToUi();
}

/** 可重複執行：已存在的清單不會被更動；舊版的清單只會改名保留，不會刪除。 */
function setup() {
  withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(TRIPS.sheet);
    if (sheet && !hasColumns_(sheet, TRIPS)) {
      let name = TRIPS.sheet + '（舊版）';
      for (let n = 2; ss.getSheetByName(name); n++) name = TRIPS.sheet + '（舊版 ' + n + '）';
      sheet.setName(name);
      sheet = null;
    }
    if (!sheet) {
      sheet = ss.insertSheet(TRIPS.sheet, 0);
      formatTable_(sheet, TRIPS);
    }
    syncTrips_();
    ss.setActiveSheet(sheet);
  });
  getPasscode_();
  SpreadsheetApp.getUi().alert('旅行清單已準備好。\n\n在「名稱」欄輸入一趟旅行，等幾秒就會建立它的分頁。');
}

/** 重新整理所有旅行；被刪掉的分頁會重新建立成空白分頁。 */
function refreshTrips() {
  withLock_(() => syncTrips_(true));
  SpreadsheetApp.getUi().alert('旅行清單已更新。');
}

function showPasscode() {
  SpreadsheetApp.getUi().alert('通行碼\n\n' + getPasscode_() + '\n\n這組可以管理所有旅行，請自己保管。\n要邀請旅伴，請給他們「旅行」分頁裡該趟旅行的邀請碼。');
}

function resetPasscode() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.alert('更換通行碼？', '你自己的裝置要重新輸入新的通行碼，旅伴的邀請碼不受影響。', ui.ButtonSet.OK_CANCEL);
  if (answer !== ui.Button.OK) return;
  PropertiesService.getScriptProperties().deleteProperty(PASSCODE_KEY);
  showPasscode();
}

/** 手動編輯試算表時自動執行：新增旅行、改名、展開或封存都會立即生效。 */
function onEdit(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() === TRIPS.sheet) {
    if (e.range.getLastRow() > TRIPS.headerRow && hasColumns_(sheet, TRIPS)) withLock_(() => syncTrips_());
    return;
  }
  if (e.range.getRow() !== EXPAND_ROW || e.range.getColumn() !== 2 || e.range.getLastRow() !== EXPAND_ROW) return;
  withLock_(() => {
    const data = readTable_(requireSheet_(TRIPS.sheet), TRIPS);
    const trip = data.items.find(item => tabIds_(item).overview === sheet.getSheetId());
    if (!trip) return;
    writeRow_(data, trip.row, { expanded: e.range.getValues()[0][0] === true });
    syncTrips_();
  });
}

// ---------- 網路 API ----------

/** 用瀏覽器打開網址時，只回報服務正常，不透露任何旅程資料。 */
function doGet() {
  return json_({ ok: true, service: 'trip-planner', version: API_VERSION });
}

function doPost(e) {
  try {
    let request;
    try {
      request = JSON.parse(e.postData.contents);
    } catch (err) {
      throw apiError_('BAD_REQUEST', '資料格式錯誤');
    }
    const access = authorize_(request);
    const tripId = access.owner ? request.tripId : access.tripId; // 旅伴不論送什麼，都只會碰到自己的旅行
    const ownerOnly = work => {
      if (!access.owner) throw apiError_('FORBIDDEN', '只有建立者可以管理旅行清單');
      return work();
    };
    const actions = {
      listTrips: () => withLock_(() => ({
        version: API_VERSION,
        role: access.owner ? 'owner' : 'guest',
        trips: locateTrips_(syncTrips_().filter(trip => access.owner || trip.id === tripId)).map(trip => publicTrip_(trip, access.owner))
      })),
      addTrip: () => ownerOnly(() => addTrip_(request.trip)),
      updateTrip: () => ownerOnly(() => updateTrip_(tripId, request.trip, request.version)),
      deleteTrip: () => ownerOnly(() => deleteTrip_(tripId)),
      getTrip: () => getTrip_(tripId, access.owner),
      locatePlace: () => locatePlace_(request.text),
      importTrip: () => importTrip_(tripId, access.owner, request),
      addItem: () => addItem_(tripId, request.table, request.item),
      updateItem: () => updateItem_(tripId, request.table, request.id, request.item, request.version),
      deleteItem: () => deleteItem_(tripId, request.table, request.id)
    };
    if (!Object.prototype.hasOwnProperty.call(actions, request.action)) throw apiError_('BAD_REQUEST', '不支援的操作');
    return json_({ ok: true, data: actions[request.action]() });
  } catch (err) {
    if (err.code) return json_({ ok: false, code: err.code, message: err.message });
    console.error(err.stack || err);
    return json_({ ok: false, code: 'SERVER_ERROR', message: '試算表處理失敗，請稍後再試' });
  }
}

/** 通行碼可管理全部旅行；邀請碼只對應一趟。 */
function authorize_(request) {
  const code = request && typeof request.passcode === 'string' ? normalizeCode_(request.passcode) : '';
  if (code.length === CODE_LENGTH) {
    if (code === normalizeCode_(getPasscode_())) return { owner: true };
    const trip = readTable_(requireSheet_(TRIPS.sheet), TRIPS).items
      .find(item => item.id && normalizeCode_(item.inviteCode) === code);
    if (trip) return { owner: false, tripId: trip.id };
  }
  Utilities.sleep(1000); // 拖慢連續猜測
  throw apiError_('UNAUTHORIZED', '通行碼或邀請碼不正確');
}

// ---------- 旅行 ----------

function addTrip_(input) {
  const trip = withFallbacks_(clean_(TRIPS, input), TRIPS);
  checkDates_(trip);
  return withLock_(() => {
    trip.id = Utilities.getUuid();
    appendRow_(readTrips_(), trip);
    return publicTrip_(locateTrips_([findById_(syncTrips_(), trip.id)])[0], true);
  });
}

function updateTrip_(id, input, knownVersion) {
  const changes = clean_(TRIPS, input);
  return withLock_(() => {
    const current = findById_(syncTrips_(), id);
    checkConflict_(TRIPS, current, knownVersion);
    checkDates_(Object.assign({}, current, changes));
    writeRow_(readTable_(requireSheet_(TRIPS.sheet), TRIPS), current.row, changes);
    return publicTrip_(locateTrips_([findById_(syncTrips_(), id)])[0], true);
  });
}

/** 刪除旅行和它的所有分頁。誤刪時可從試算表的「檔案 → 版本記錄」還原。 */
function deleteTrip_(id) {
  return withLock_(() => {
    const trip = findById_(syncTrips_(), id);
    const sheet = requireSheet_(TRIPS.sheet);
    const ss = sheet.getParent();
    const ids = Object.values(tabIds_(trip));
    if (sheet.getMaxRows() <= TRIPS.headerRow + 1) sheet.insertRowAfter(sheet.getMaxRows());
    sheet.deleteRow(trip.row); // 先刪清單那一列，中途失敗也不會留下打不開的旅行
    if (sheet.isSheetHidden()) sheet.showSheet(); // 試算表至少要留一個看得到的分頁
    ss.getSheets().filter(tab => ids.indexOf(tab.getSheetId()) >= 0).forEach(tab => ss.deleteSheet(tab));
    return { id: id };
  });
}

function getTrip_(tripId, isOwner) {
  return withLock_(() => readTrip_(tripId, isOwner));
}

function readTrip_(tripId, isOwner) {
  const trip = locateTrips_([findById_(syncTrips_(), tripId)])[0];
  const result = {};
  Object.keys(TABLES).forEach(name => {
    const items = readItems_(trip, name);
    result[name] = items.map(item => publicItem_(item, TABLES[name]));
  });
  result.trip = publicTrip_(trip, isOwner);
  return result;
}

/**
 * 一次套用整份行程檔的修改，完成後回傳最新的旅行資料。沒有 tripId 時會建立新的旅行。
 * request.trip：旅行資料；request.changes：{ 分頁: { add: [內容], update: [{ id, version, item }], remove: [{ id, version }] } }
 * 先檢查全部內容才開始寫入，避免只套用一半。
 */
function importTrip_(tripId, isOwner, request) {
  if (!isOwner && (!tripId || request.trip)) throw apiError_('FORBIDDEN', '只有建立者可以管理旅行清單');
  const changes = request.changes || {};
  const tripFields = request.trip && clean_(TRIPS, request.trip);
  const plans = Object.keys(changes).map(name => {
    if (IMPORT_TABLES.indexOf(name) < 0) throw apiError_('BAD_REQUEST', '行程檔不能修改這個分頁');
    const table = tableByName_(name);
    const list = kind => Array.isArray(changes[name][kind]) ? changes[name][kind] : [];
    return {
      name: name,
      add: list('add').map(item => withFallbacks_(clean_(table, item), table)),
      update: list('update').map(entry => ({ id: entry.id, version: entry.version, fields: clean_(table, entry.item) })),
      remove: list('remove')
    };
  });

  return withLock_(() => {
    let trips = syncTrips_();
    const current = tripId ? findById_(trips, tripId) : withFallbacks_(Object.assign({}, tripFields), TRIPS);
    const trip = Object.assign({}, current, tripFields);
    checkDates_(trip);
    if (tripId && tripFields) checkConflict_(TRIPS, current, request.version);
    if (tripId) plans.forEach(plan => {
      const items = readItems_(current, plan.name);
      plan.update.concat(plan.remove).forEach(entry => {
        const item = findById_(items, entry.id);
        checkConflict_(TABLES[plan.name], item, entry.version);
        entry.row = item.row;
      });
    });

    if (!tripId) {
      tripId = Utilities.getUuid();
      appendRow_(readTable_(requireSheet_(TRIPS.sheet), TRIPS), Object.assign({}, trip, { id: tripId }));
      trips = syncTrips_();
    } else if (tripFields) {
      writeRow_(readTable_(requireSheet_(TRIPS.sheet), TRIPS), current.row, tripFields);
      trips = syncTrips_();
    }
    const saved = findById_(trips, tripId);
    plans.forEach(plan => {
      const data = readUpgraded_(tripSheet_(saved, plan.name), TABLES[plan.name]);
      plan.update.forEach(entry => writeRow_(data, entry.row, entry.fields));
      appendRows_(data, plan.add);
      // 從最下面開始刪，上面的列號才不會跑掉
      plan.remove.map(entry => entry.row).sort((a, b) => b - a).forEach(row => deleteRow_(data, row));
    });
    return readTrip_(tripId, isOwner);
  });
}

function checkDates_(trip) {
  if (trip.startDate && trip.endDate && trip.endDate < trip.startDate) throw apiError_('INVALID', '結束日期不能早於開始日期');
}

function readTrips_() {
  return readUpgraded_(requireSheet_(TRIPS.sheet), TRIPS);
}

/** 讀取分頁，並補上新版才有的欄位。會修改試算表，所以要在鎖定中呼叫。 */
function readUpgraded_(sheet, table) {
  const data = readTable_(sheet, table);
  const missing = table.columns.filter(column => !data.columns[column.key]);
  if (!missing.length) return data;
  missing.forEach(column => {
    const previous = table.columns[table.columns.indexOf(column) - 1];
    const index = columnMap_(sheet, table)[previous.key] + 1;
    sheet.insertColumnAfter(index - 1);
    sheet.getRange(table.headerRow + 1, index, sheet.getMaxRows() - table.headerRow, 1).clearDataValidations().setNumberFormat('General'); // 新欄位會沿用左邊那欄的格式
    formatColumn_(sheet, table, column, index);
  });
  return readTable_(sheet, table);
}

/** 目的地改變時重新查詢座標。行程還沒有地點時，App 用它決定地球上的位置。 */
function locateTrips_(trips) {
  const basisOf = trip => JSON.stringify([trip.destination]);
  const waiting = trips.filter(trip => trip.locatedBy !== basisOf(trip));
  if (!waiting.length) return trips;
  const data = readTable_(requireSheet_(TRIPS.sheet), TRIPS);
  waiting.forEach((trip, i) => {
    trip.lat = null;
    trip.lng = null;
    if (i >= LOCATE_LIMIT) return; // 下次讀取時再查
    const place = trip.destination.split(/[、,，;；\/／]/)[0].trim(); // 有好幾個目的地時，以第一個為準
    const point = place ? geocode_(place) : null;
    if (point) { trip.lat = point.lat; trip.lng = point.lng; }
    trip.locatedBy = basisOf(trip);
    writeRow_(data, trip.row, { lat: point ? point.lat : '', lng: point ? point.lng : '', locatedBy: trip.locatedBy });
  });
  return trips;
}

/** 讓總清單和各趟旅行的分頁保持一致。沒有變動的旅行會直接略過。 */
function syncTrips_(force) {
  const data = readTrips_();
  const sheet = data.sheet;
  const seen = {};
  let created = false;
  data.items.forEach(trip => {
    if (trip.id && seen[trip.id]) { trip.id = ''; trip.tabs = ''; trip.synced = ''; trip.inviteCode = ''; } // 整列複製出來的旅行
    const defaults = {};
    TRIPS.columns.forEach(column => {
      if (column.fallback && !trip[column.key]) defaults[column.key] = trip[column.key] = column.fallback;
    });
    if (!trip.id) {
      defaults.id = trip.id = Utilities.getUuid();
      defaults.tabs = trip.tabs;
    }
    // 清空邀請碼就會換一組新的；太短的自訂碼容易被猜到，也會換掉
    if (normalizeCode_(trip.inviteCode).length !== CODE_LENGTH) defaults.inviteCode = trip.inviteCode = makeCode_();
    if (Object.keys(defaults).length) writeRow_(data, trip.row, defaults);
    seen[trip.id] = true;

    // 版本改變時重新整理一次，讓舊的旅行補上新版才有的分頁
    const info = JSON.stringify([API_VERSION, trip.name, trip.startDate, trip.endDate, trip.destination, trip.members, trip.homeCurrency, trip.expanded, trip.archived]);
    if (trip.synced === info && !force) return;
    if (prepareTabs_(data, trip)) created = true;
    trip.synced = info;
    writeRow_(data, trip.row, { synced: info });
  });
  if (created) sheet.getParent().setActiveSheet(sheet); // 新增分頁時，畫面留在旅行清單
  return data.items;
}

/** 建立缺少的分頁、同步名稱，並決定哪些要顯示。已有資料的分頁內容不會被更動。 */
function prepareTabs_(data, trip) {
  const ss = data.sheet.getParent();
  const ids = tabIds_(trip);
  const all = ss.getSheets();
  const kinds = [['overview', OVERVIEW_SHEET]].concat(Object.keys(TABLES).map(name => [name, TABLES[name].sheet]));
  const tabs = {};
  kinds.forEach(([kind]) => { tabs[kind] = all.find(tab => tab.getSheetId() === ids[kind]); });

  // 不同旅行可以同名，分頁名稱則自動加上編號
  const own = Object.values(tabs).filter(Boolean).map(tab => tab.getSheetId());
  const taken = all.filter(tab => own.indexOf(tab.getSheetId()) < 0).map(tab => tab.getName().toLowerCase());
  const base = trip.name.replace(/[:\\\/?*\[\]']/g, ' ').trim().slice(0, 60) || '旅行';
  let prefix = base;
  for (let n = 2; kinds.some(([, title]) => taken.indexOf((prefix + '-' + title).toLowerCase()) >= 0); n++) prefix = base + ' ' + n;

  let created = false;
  kinds.forEach(([kind, title]) => {
    const name = prefix + '-' + title;
    if (!tabs[kind]) {
      tabs[kind] = ss.insertSheet(name, ss.getNumSheets());
      ids[kind] = tabs[kind].getSheetId();
      trip.tabs = JSON.stringify(ids);
      writeRow_(data, trip.row, { tabs: trip.tabs }); // 先記下分頁，中途失敗時下次可以接著完成
      tabs[kind].setTabColor(TAB_COLORS[(trip.row - 2) % TAB_COLORS.length]);
      created = true;
    } else if (tabs[kind].getName() !== name) {
      tabs[kind].setName(name);
    }
    if (kind !== 'overview' && tabs[kind].getLastRow() === 0) formatTable_(tabs[kind], TABLES[kind]);
  });

  writeOverview_(tabs, trip, data.sheet.getSheetId());
  writeTripFormulas_(data, trip, tabs);
  kinds.forEach(([kind]) => {
    const visible = !trip.archived && (kind === 'overview' || trip.expanded);
    if (visible === tabs[kind].isSheetHidden()) {
      if (visible) tabs[kind].showSheet();
      else tabs[kind].hideSheet();
    }
  });
  return created;
}

function tabIds_(trip) {
  try {
    return JSON.parse(trip.tabs) || {};
  } catch (err) {
    return {};
  }
}

/** 產生其他分頁可用的欄位範圍，例如 '桃園-記帳'!$C$2:$C */
function columnRange_(sheet, table, key) {
  const letter = columnLetter_(columnMap_(sheet, table)[key]);
  return "'" + sheet.getName().replace(/'/g, "''") + "'!$" + letter + '$2:$' + letter;
}

/** 金額乘匯率加總。用自己的幣別記帳、匯率留空時當作 1，和 App 的算法相同 */
function spentFormula_(sheet, homeCurrency) {
  const range = key => columnRange_(sheet, TABLES.expenses, key);
  const isHome = '((' + range('currency') + '="")+(' + range('currency') + '="' + String(homeCurrency).replace(/"/g, '""') + '")>0)';
  return '=SUMPRODUCT(' + range('amount') + ',' + range('rate') + '+(' + range('rate') + '="")*' + isHome + ')';
}

function writeOverview_(tabs, trip, listId) {
  const sheet = tabs.overview;
  const rows = [
    ['旅行名稱', trip.name],
    ['日期', (trip.startDate || '未定') + ' ～ ' + (trip.endDate || '未定')],
    ['目的地', trip.destination],
    ['旅伴', trip.members],
    ['總花費（' + trip.homeCurrency + '）', ''],
    ['未完成的清單', ''],
    ['展開分頁', ''],
    ['', '勾選上面的「展開分頁」，就能編輯交通票券、行程、記帳、清單等資料。旅行名稱和日期請到旅行清單修改。']
  ];
  sheet.getRange(1, 1, rows.length, 2).setNumberFormat('@').setValues(rows.map(row => row.map(safeCell_)));
  sheet.getRange(5, 2).setNumberFormat('#,##0').setFormula(spentFormula_(tabs.expenses, trip.homeCurrency));
  sheet.getRange(6, 2).setNumberFormat('0').setFormula('=COUNTIFS(' + columnRange_(tabs.checklist, TABLES.checklist, 'title') +
    ',"?*",' + columnRange_(tabs.checklist, TABLES.checklist, 'done') + ',FALSE)');
  sheet.getRange(EXPAND_ROW, 2).setNumberFormat('General')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build()).setValue(trip.expanded);
  sheet.getRange(8, 1).setNumberFormat('General').setFormula('=HYPERLINK("#gid=' + listId + '","← 回到旅行清單")');
  sheet.getRange(1, 1, EXPAND_ROW, 1).setFontWeight('bold').setBackground('#e8f1ef');
  sheet.getRange(1, 2, EXPAND_ROW, 1).setHorizontalAlignment('left');
  sheet.getRange(1, 2).setFontSize(14).setFontWeight('bold');
  sheet.getRange(8, 2).setFontColor('#666666').setWrap(true);
  sheet.setColumnWidth(1, 150);
  sheet.setColumnWidth(2, 360);
}

function writeTripFormulas_(data, trip, tabs) {
  const cell = key => '$' + columnLetter_(data.columns[key]) + trip.row;
  const start = cell('startDate');
  const end = cell('endDate');
  data.sheet.getRange(trip.row, data.columns.link).setFormula('=HYPERLINK("#gid=' + tabs.overview.getSheetId() + '","開啟 →")');
  data.sheet.getRange(trip.row, data.columns.spent).setFormula(spentFormula_(tabs.expenses, trip.homeCurrency));
  data.sheet.getRange(trip.row, data.columns.status).setFormula(
    '=IF(' + start + '="","未定日期",IF(TODAY()<' + start + ',"還有 "&(' + start + '-TODAY())&" 天",' +
    'IF(TODAY()<=MAX(' + start + ',' + end + '),"旅行中","已結束")))');
}

// ---------- 行程、記帳、清單、連結 ----------

function addItem_(tripId, tableName, input) {
  const table = tableByName_(tableName);
  const item = withFallbacks_(clean_(table, input), table);
  return withLock_(() => {
    const trip = findById_(syncTrips_(), tripId);
    item.id = Utilities.getUuid();
    if (tableName === 'expenses') {
      if (typeof item.amount !== 'number') throw apiError_('INVALID', '請填寫金額');
      if (!item.currency) item.currency = trip.currency;
      if (typeof item.rate !== 'number') {
        if (item.currency !== trip.homeCurrency) throw apiError_('INVALID', '請填寫匯率');
        item.rate = 1;
      }
    }
    appendRow_(readUpgraded_(tripSheet_(trip, tableName), table), item);
    return publicItem_(findById_(readItems_(trip, tableName), item.id), table);
  });
}

function updateItem_(tripId, tableName, id, input, knownVersion) {
  const table = tableByName_(tableName);
  const changes = clean_(table, input);
  if (tableName === 'expenses' && (changes.amount === '' || changes.rate === '')) throw apiError_('INVALID', '金額和匯率不能空白');
  return withLock_(() => {
    const trip = findById_(syncTrips_(), tripId);
    const current = findById_(readItems_(trip, tableName), id);
    checkConflict_(table, current, knownVersion);
    writeRow_(readUpgraded_(tripSheet_(trip, tableName), table), current.row, changes);
    return publicItem_(findById_(readItems_(trip, tableName), id), table);
  });
}

function deleteItem_(tripId, tableName, id) {
  const table = tableByName_(tableName);
  return withLock_(() => {
    const trip = findById_(syncTrips_(), tripId);
    const item = findById_(readItems_(trip, tableName), id);
    deleteRow_({ sheet: tripSheet_(trip, tableName), table: table }, item.row);
    return { id: id };
  });
}

/** 讀取某趟旅行的資料，並替手動新增或修改的列補上 ID 和座標。 */
function readItems_(trip, tableName) {
  const data = readUpgraded_(tripSheet_(trip, tableName), tableByName_(tableName));
  const seen = {};
  data.items.forEach(item => {
    if (!item.id || seen[item.id]) {
      item.id = Utilities.getUuid();
      writeRow_(data, item.row, { id: item.id });
    }
    seen[item.id] = true;
  });
  if (tableName === 'spots') updateCoordinates_(data);
  return data.items;
}

/** 地點、地址或連結改變時重新查詢座標。從最下面開始，剛新增的會最先處理。 */
function updateCoordinates_(data) {
  let lookups = 0;
  data.items.slice().reverse().forEach(spot => {
    const update = (latKey, lngKey, basisKey, basis, find) => {
      if (spot[basisKey] === basis) return;
      spot[latKey] = null;
      spot[lngKey] = null; // 還沒輪到查詢的地點，先不要顯示舊座標
      if (basis && lookups++ >= LOCATE_LIMIT) return;
      const point = basis ? find() : null;
      if (point) { spot[latKey] = point.lat; spot[lngKey] = point.lng; }
      spot[basisKey] = basis;
      writeRow_(data, spot.row, { [latKey]: point ? point.lat : '', [lngKey]: point ? point.lng : '', [basisKey]: basis });
    };
    update('lat', 'lng', 'locatedBy', locateBasis_(spot), () => locate_(spot));
    const ends = routeEnds_(spot.name);
    const endPlace = ends ? spot.endPlace || ends[1] : '';
    update('endLat', 'endLng', 'endLocatedBy', endPlace, () => findPlace_(endPlace));
  });
}

function tableByName_(name) {
  if (typeof name === 'string' && Object.prototype.hasOwnProperty.call(TABLES, name)) return TABLES[name];
  throw apiError_('BAD_REQUEST', '沒有這個分頁');
}

function tripSheet_(trip, tableName) {
  const id = tabIds_(trip)[tableName];
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets().find(tab => tab.getSheetId() === id);
  if (!sheet) throw apiError_('TAB_MISSING', '找不到「' + trip.name + '」的' + TABLES[tableName].sheet + '分頁，可能已被刪除');
  return sheet;
}

function isShared_(column) {
  return column.type !== 'auto' && !column.sheetOnly;
}

function publicItem_(item, table) {
  const result = { id: item.id, version: version_(table, item) };
  table.columns.forEach(column => { if (isShared_(column)) result[column.key] = item[column.key]; });
  if (table === TABLES.spots || table === TRIPS) { result.lat = item.lat; result.lng = item.lng; }
  if (table === TABLES.spots) { result.endLat = item.endLat; result.endLng = item.endLng; }
  return result;
}

function publicTrip_(trip, isOwner) {
  const result = publicItem_(trip, TRIPS);
  result.spent = trip.spent || 0;
  if (isOwner) result.inviteCode = trip.inviteCode;
  result.members = trip.members.split(/[,，、]/).map(name => name.trim()).filter(Boolean);
  return result;
}

/** 用內容產生版本碼，所以直接在試算表修改也能偵測到衝突。 */
function version_(table, item) {
  const content = JSON.stringify(table.columns.filter(isShared_).map(column => item[column.key]));
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, content, Utilities.Charset.UTF_8));
}

function checkConflict_(table, current, knownVersion) {
  if (knownVersion !== undefined && knownVersion !== version_(table, current)) {
    throw apiError_('CONFLICT', '這筆資料剛被別人修改，請重新整理後再試');
  }
}

// ---------- 通用的表格讀寫 ----------

function readTable_(sheet, table) {
  const columns = columnMap_(sheet, table);
  const first = table.headerRow + 1;
  const count = sheet.getLastRow() - table.headerRow;
  const items = [];
  if (count > 0) {
    const range = sheet.getRange(first, 1, count, sheet.getLastColumn());
    const values = range.getValues();
    const shown = range.getDisplayValues();
    const timeZone = sheet.getParent().getSpreadsheetTimeZone();
    values.forEach((row, i) => {
      const item = { row: first + i };
      table.columns.forEach(column => {
        const index = columns[column.key] - 1;
        item[column.key] = index >= 0 ? readCell_(column, row[index], shown[i][index], timeZone) : readCell_(column, '', '', timeZone);
      });
      if (item[table.required]) items.push(item); // 沒有名稱的列視為空白列
    });
  }
  return { sheet: sheet, table: table, columns: columns, items: items };
}

function readCell_(column, value, shown, timeZone) {
  if (column.type === 'date') return dateText_(value, timeZone);
  if (column.type === 'time') return timeText_(shown);
  if (column.type === 'bool') return value === true;
  if (column.type === 'number' || ['lat', 'lng', 'endLat', 'endLng', 'spent'].indexOf(column.key) >= 0) return typeof value === 'number' ? value : null;
  return String(shown).trim();
}

/** 依標題找欄位，使用者調整欄位順序也不會出錯。 */
function columnMap_(sheet, table) {
  const width = sheet.getLastColumn();
  const headers = width ? sheet.getRange(table.headerRow, 1, 1, width).getDisplayValues()[0].map(text => text.trim()) : [];
  const map = {};
  table.columns.forEach(column => {
    const index = headers.indexOf(column.title);
    if (index < 0 && column.addLater) return; // 由 readUpgraded_ 補上
    if (index < 0) throw apiError_('SHEET_CHANGED', '「' + sheet.getName() + '」分頁找不到欄位：' + column.title);
    map[column.key] = index + 1;
  });
  return map;
}

function hasColumns_(sheet, table) {
  try {
    columnMap_(sheet, table);
    return true;
  } catch (err) {
    return false;
  }
}

/** 核取方塊會讓空白列看起來有資料，所以用必填欄位判斷最後一列，不用 getLastRow。 */
function appendRow_(data, fields) {
  const last = data.items.length ? data.items[data.items.length - 1].row : data.table.headerRow;
  if (last + 1 > data.sheet.getMaxRows()) data.sheet.insertRowAfter(data.sheet.getMaxRows());
  writeRow_(data, last + 1, fields);
}

/** 一次新增多列。每一欄只寫入一次，資料多時比逐列寫入快很多。 */
function appendRows_(data, items) {
  if (!items.length) return;
  const first = (data.items.length ? data.items[data.items.length - 1].row : data.table.headerRow) + 1;
  const missing = first + items.length - 1 - data.sheet.getMaxRows();
  if (missing > 0) data.sheet.insertRowsAfter(data.sheet.getMaxRows(), missing);
  items.forEach(item => {
    item.id = Utilities.getUuid();
    const point = data.table === TABLES.spots && pointFromUrl_(item.mapUrl);
    if (point) Object.assign(item, point, { locatedBy: locateBasis_(item) });
  });
  data.table.columns.forEach(column => {
    if (!items.some(item => item[column.key] !== undefined)) return;
    const empty = column.type === 'bool' ? false : '';
    data.sheet.getRange(first, data.columns[column.key], items.length, 1)
      .setValues(items.map(item => [item[column.key] === undefined ? empty : safeCell_(item[column.key])]));
  });
}

function deleteRow_(data, row) {
  // 試算表不允許刪掉最後一列非凍結列，所以先補一列
  if (data.sheet.getMaxRows() <= data.table.headerRow + 1) data.sheet.insertRowAfter(data.sheet.getMaxRows());
  data.sheet.deleteRow(row);
}

function writeRow_(data, row, fields) {
  Object.keys(fields).forEach(key => {
    data.sheet.getRange(row, data.columns[key]).setValue(safeCell_(fields[key]));
  });
}

/** 避免使用者輸入的文字被當成公式執行。讀取時會去掉前面的空白。 */
function safeCell_(value) {
  return typeof value === 'string' && /^\s*[=+\-@]/.test(value) ? ' ' + value.trim() : value;
}

/** 檢查 App 送來的資料，只留下允許修改的欄位。 */
function clean_(table, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw apiError_('BAD_REQUEST', '缺少資料');
  const result = {};
  table.columns.forEach(column => {
    let value = input[column.key];
    if (value === undefined || !isShared_(column)) return;
    const invalid = reason => apiError_('INVALID', '「' + column.title + '」' + reason);

    if (column.type === 'bool') {
      if (typeof value !== 'boolean') throw invalid('格式錯誤');
    } else if (column.type === 'number') {
      if (value !== '' && (typeof value !== 'number' || !isFinite(value) || value < 0)) throw invalid('必須是 0 以上的數字');
    } else {
      if (column.key === 'members' && Array.isArray(value)) value = value.join('、');
      if (typeof value !== 'string') throw invalid('格式錯誤');
      value = value.trim();
      if (value.length > MAX_TEXT) throw invalid('內容太長');
      if (value) {
        if (column.type === 'date' && !isDate_(value)) throw invalid('格式應為 2027-04-01');
        if (column.type === 'time') {
          value = timeText_(value);
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw invalid('格式應為 09:30');
        }
        if (column.type === 'choice' && column.options.indexOf(value) < 0) throw invalid('沒有這個選項');
        if (column.key === 'location' && !isPoint_(value)) throw invalid('格式應為 25.03, 121.56');
        if (column.key === 'color' && !/^#[0-9a-f]{6}$/i.test(value)) throw invalid('格式應為 #1567fb');
        if (column.type === 'url' && !/^https:\/\//i.test(value)) throw invalid('必須以 https:// 開頭');
      }
    }
    if (column.key === table.required && !value) throw invalid('不能空白');
    result[column.key] = value;
  });
  return result;
}

/** 新增時補上預設值，並確認必填欄位。 */
function withFallbacks_(item, table) {
  table.columns.forEach(column => {
    if (column.key === table.required && !item[column.key]) throw apiError_('INVALID', '「' + column.title + '」不能空白');
    if (column.fallback && !item[column.key]) item[column.key] = column.fallback;
  });
  return item;
}

function findById_(items, id) {
  const found = items.find(item => id && item.id === id);
  if (!found) throw apiError_('NOT_FOUND', '找不到這筆資料，可能已被刪除');
  return found;
}

// ---------- 小工具 ----------

/** 這些內容改變時，座標要重新查詢。 */
function locateBasis_(spot) {
  const basis = [spot.name, spot.address, spot.mapUrl].map(text => text || '');
  if (SHORT_MAP_URL.test(spot.mapUrl)) basis.push('expanded'); // 舊版讀不懂短網址，讓這些地點重新查一次
  if (routeEnds_(spot.name) && !spot.address && !spot.mapUrl) basis.push('start'); // 舊版拿整串「A → B」去查，重新只查 A
  return JSON.stringify(basis);
}

/** 從完整的 Google Maps 網址取座標；短網址要先用 expandUrl_ 展開。 */
function pointFromUrl_(url) {
  const match = (url || '').match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) || (url || '').match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  return match ? { lat: Number(match[1]), lng: Number(match[2]) } : null;
}

/** 先看連結，再看地址。連結讀不到又沒有地址時不用名稱猜，讓 App 提醒使用者確認。 */
function locate_(spot) {
  const found = spot.mapUrl && findPlace_(spot.mapUrl);
  if (found || (spot.mapUrl && !spot.address)) return found;
  const ends = routeEnds_(spot.name);
  return findPlace_(spot.address || (ends ? ends[0] : spot.name));
}

/** 名稱是「A站 → B站」時，拆出起點和終點；其他回傳 null。 */
function routeEnds_(name) {
  const stops = name.split('→').map(stop => stop.trim()).filter(Boolean);
  return stops.length > 1 ? [stops[0], stops[stops.length - 1]] : null;
}

/** 儲存前先查給使用者確認。找不到時回傳 null。 */
function locatePlace_(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) throw apiError_('BAD_REQUEST', '缺少地點');
  const found = findPlace_(text.trim());
  if (found && !found.address) found.address = addressOf_(found);
  return found;
}

/** 用連結、座標、地址或名稱找位置。結果暫存 6 小時，確認時和存檔後才會是同一個位置。 */
function findPlace_(text) {
  const cache = CacheService.getScriptCache();
  const key = 'place-' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, text, Utilities.Charset.UTF_8));
  const saved = cache.get(key);
  if (saved) return JSON.parse(saved);
  const found = /^https?:\/\//i.test(text) ? placeFromUrl_(text) : placeFromText_(text);
  if (found) cache.put(key, JSON.stringify(found), 21600);
  return found;
}

function placeFromText_(text) {
  if (!isPoint_(text)) return geocode_(text);
  const parts = text.split(/[,，]/).map(Number);
  return { lat: parts[0], lng: parts[1], address: '', name: '', isExact: true };
}

function placeFromUrl_(url) {
  const full = expandUrl_(url);
  if (!/^https?:\/\/([\w-]+\.)*google\.[a-z.]+[\/?]/i.test(full)) return null;
  const textOf = pattern => {
    const match = full.match(pattern);
    try {
      return match ? decodeURIComponent(match[1].replace(/\+/g, ' ')).replace(/^loc:/, '').trim() : '';
    } catch (err) {
      return '';
    }
  };
  const title = textOf(/\/maps\/place\/([^\/@?#]+)/);
  const name = /^[-\d\s.,°'"NSEW]+$/.test(title) ? '' : title; // 自己放的圖釘，標題是座標
  const point = pointFromUrl_(full);
  // 有 !3d 的是地點本身，只有 @ 的是畫面中心，不一定準
  if (point && /!3d-?\d/.test(full)) return { lat: point.lat, lng: point.lng, address: '', name: name, isExact: true };
  const query = textOf(/[?&](?:q|query)=([^&#]+)/) || textOf(/\/maps\/search\/([^\/@?#]+)/) || title;
  const found = query && !(point && !isPoint_(query)) ? placeFromText_(query) : null;
  if (found) return Object.assign(found, { name: name });
  return point ? { lat: point.lat, lng: point.lng, address: '', name: name, isExact: false } : null;
}

/** 手機分享的短網址裡沒有位置，要看它轉址到哪裡。只連到 Google 的短網址，不會連到其他網站。 */
function expandUrl_(url) {
  try {
    for (let i = 0; i < 5 && SHORT_MAP_URL.test(url); i++) {
      const headers = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true }).getHeaders();
      const next = headers.Location || headers.location;
      if (!next) break;
      url = next;
    }
    const consent = url.match(/^https:\/\/consent\.google\.[^?]+\?(?:.*&)?continue=([^&]+)/); // 歐洲會先轉到同意頁
    return consent ? decodeURIComponent(consent[1]) : url;
  } catch (err) {
    console.warn('展開短網址失敗：' + err.message);
    return url;
  }
}

function geocode_(text) {
  try {
    const found = Maps.newGeocoder().setLanguage('zh-TW').geocode(text);
    if (found.status === 'OK' && found.results.length) {
      const best = found.results[0];
      return { lat: best.geometry.location.lat, lng: best.geometry.location.lng, address: best.formatted_address, name: '', isExact: !best.partial_match };
    }
  } catch (err) {
    console.warn('查詢座標失敗：' + err.message); // 沒有座標仍可儲存
  }
  return null;
}

function addressOf_(point) {
  try {
    const found = Maps.newGeocoder().setLanguage('zh-TW').reverseGeocode(point.lat, point.lng);
    if (found.status === 'OK' && found.results.length) return found.results[0].formatted_address;
  } catch (err) {
    console.warn('查詢地址失敗：' + err.message);
  }
  return point.lat + ', ' + point.lng;
}

/** 緯度在前、經度在後，和 Google 地圖複製出來的順序一樣。 */
function isPoint_(text) {
  const match = text.match(/^(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)$/);
  return Boolean(match) && Math.abs(match[1]) <= 90 && Math.abs(match[2]) <= 180;
}

function isDate_(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(text + 'T00:00:00Z');
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

function dateText_(value, timeZone) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, timeZone, 'yyyy-MM-dd');
  }
  const match = String(value).trim().match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
  return match ? match[1] + '-' + match[2].padStart(2, '0') + '-' + match[3].padStart(2, '0') : '';
}

function timeText_(value) {
  const match = String(value).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  return match ? match[1].padStart(2, '0') + ':' + match[2] : String(value).trim();
}

function columnLetter_(index) {
  let letters = '';
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + (n - 1) % 26) + letters;
  return letters;
}

function getPasscode_() {
  const properties = PropertiesService.getScriptProperties();
  let passcode = properties.getProperty(PASSCODE_KEY);
  if (!passcode) {
    passcode = makeCode_();
    properties.setProperty(PASSCODE_KEY, passcode);
  }
  return passcode;
}

function makeCode_() {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 個字，排除容易看錯的 0/O、1/I
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  return bytes.slice(0, CODE_LENGTH).map(b => alphabet.charAt(b & 31)).join('').replace(/(.{4})(?=.)/g, '$1-');
}

function normalizeCode_(text) {
  return text.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/** 不可巢狀呼叫：內層結束時會提早釋放鎖定。 */
function withLock_(work) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw apiError_('BUSY', '目前有其他人正在儲存，請稍後再試');
  try {
    const result = work();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

function requireSheet_(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw apiError_('NOT_READY', '找不到「' + name + '」分頁，請先執行「旅行 App → 1. 建立旅行清單」');
  return sheet;
}

function apiError_(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function json_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- 建立分頁 ----------

function formatTable_(sheet, table) {
  table.columns.forEach((column, i) => formatColumn_(sheet, table, column, i + 1));
  sheet.setFrozenRows(table.headerRow);
}

function formatColumn_(sheet, table, column, index) {
  sheet.getRange(table.headerRow, index).setValue(column.title)
    .setFontWeight('bold').setBackground('#1f7766').setFontColor('#ffffff');
  const range = sheet.getRange(table.headerRow + 1, index, sheet.getMaxRows() - table.headerRow, 1);
  const rule = validation_(column);
  if (rule) range.setDataValidation(rule);
  if (column.type === 'date') range.setNumberFormat('yyyy-mm-dd');
  else if (['text', 'time', 'url', 'choice'].indexOf(column.type) >= 0) range.setNumberFormat('@'); // 避免 1/2 被轉成日期
  if (column.key === 'spent') range.setNumberFormat('#,##0');
  if (column.type === 'auto') range.setFontColor('#666666');
  if (column.hidden) sheet.hideColumns(index);
  else sheet.setColumnWidth(index, column.width);
}

function validation_(column) {
  const rule = SpreadsheetApp.newDataValidation();
  if (column.type === 'date') return rule.requireDate().setAllowInvalid(false).build();
  if (column.type === 'bool') return rule.requireCheckbox().build();
  if (column.type === 'number') return rule.requireNumberGreaterThanOrEqualTo(0).setAllowInvalid(false).build();
  if (column.type === 'choice') return rule.requireValueInList(column.options, true).setAllowInvalid(false).build();
  return null;
}
