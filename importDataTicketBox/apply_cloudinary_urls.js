const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const MERGED_FILE = path.join(DIR, 'ticketbox_merged.json');
const BACKUP_FILE = path.join(DIR, 'ticketbox_merged.backup.json');
const CACHE_FILE = path.join(DIR, 'cloudinary_cache.json');
const OUTPUT_FILE = path.join(DIR, 'ticketbox_merged_cloudinary.json');

console.log('🚀 Bắt đầu quá trình cập nhật link Cloudinary vào file dữ liệu JSON...\n');

// 1. Kiểm tra tồn tại các file
if (!fs.existsSync(MERGED_FILE)) {
  console.error(`❌ Không tìm thấy file: ${MERGED_FILE}`);
  process.exit(1);
}
if (!fs.existsSync(CACHE_FILE)) {
  console.error(`❌ Không tìm thấy file cache: ${CACHE_FILE}`);
  process.exit(1);
}

// 2. Tạo bản sao lưu an toàn nếu chưa có
if (!fs.existsSync(BACKUP_FILE)) {
  fs.copyFileSync(MERGED_FILE, BACKUP_FILE);
  console.log(`✅ Đã tạo file sao lưu an toàn tại: ${path.basename(BACKUP_FILE)}`);
} else {
  console.log(`ℹ️ Đã có file sao lưu từ trước: ${path.basename(BACKUP_FILE)}`);
}

// 3. Đọc dữ liệu
const cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
const events = JSON.parse(fs.readFileSync(MERGED_FILE, 'utf8'));

console.log(`📊 Số lượng ảnh trong cache Cloudinary: ${Object.keys(cache).length}`);
console.log(`📊 Số lượng sự kiện cần xử lý: ${events.length}\n`);

// 4. Thực hiện ánh xạ và thay thế link
let bannerCount = 0;
let orgLogoCount = 0;
const samples = [];

events.forEach((item, index) => {
  const res = item.data && item.data.result ? item.data.result : item;

  // Thay thế Banner URL
  if (res.bannerURL && cache[res.bannerURL]) {
    const oldUrl = res.bannerURL;
    res.bannerURL = cache[oldUrl];
    bannerCount++;
    if (samples.length < 2) {
      samples.push({
        type: 'Banner sự kiện',
        event: res.title,
        old: oldUrl,
        new: res.bannerURL
      });
    }
  }

  // Thay thế Org Logo URL
  if (res.orgLogoURL && cache[res.orgLogoURL]) {
    const oldUrl = res.orgLogoURL;
    res.orgLogoURL = cache[oldUrl];
    orgLogoCount++;
    if (samples.length < 3 && res.orgLogoURL !== res.bannerURL) {
      samples.push({
        type: 'Logo Ban tổ chức',
        org: res.orgName,
        old: oldUrl,
        new: res.orgLogoURL
      });
    }
  }
});

// 5. Ghi lại dữ liệu ra file
fs.writeFileSync(MERGED_FILE, JSON.stringify(events, null, 2), 'utf8');
fs.writeFileSync(OUTPUT_FILE, JSON.stringify(events, null, 2), 'utf8');

console.log('----------------------------------------------------');
console.log(`🎉 HOÀN TẤT CẬP NHẬT!`);
console.log(`✅ Đã thay thế Banner sự kiện: ${bannerCount}/${events.length} sự kiện`);
console.log(`✅ Đã thay thế Logo Ban tổ chức: ${orgLogoCount} logo`);
console.log(`📁 File chính đã được cập nhật: ${path.basename(MERGED_FILE)}`);
console.log(`📁 File xuất riêng để kiểm tra: ${path.basename(OUTPUT_FILE)}`);
console.log('----------------------------------------------------\n');

console.log('🔍 Mẫu dữ liệu sau khi chuyển đổi:');
samples.forEach((s, idx) => {
  console.log(`\n[Ví dụ ${idx + 1}] - ${s.type}: ${s.event || s.org || ''}`);
  console.log(`  - Link cũ:  ${s.old}`);
  console.log(`  - Link mới: ${s.new}`);
});
