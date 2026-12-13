const admin = require('firebase-admin');
const fs = require('fs');
const cloudinary = require('cloudinary').v2;

// 1. Khởi tạo Firebase Admin
const serviceAccount = require("./service-account.json");
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// 2. Khởi tạo cấu hình Cloudinary nếu có cấu hình hợp lệ
let isCloudinaryConfigured = false;
try {
  if (fs.existsSync('./cloudinary-config.json')) {
    const cloudConfig = JSON.parse(fs.readFileSync('./cloudinary-config.json', 'utf8'));
    if (cloudConfig.cloud_name && cloudConfig.cloud_name !== 'YOUR_CLOUD_NAME') {
      cloudinary.config({
        cloud_name: cloudConfig.cloud_name,
        api_key: cloudConfig.api_key,
        api_secret: cloudConfig.api_secret
      });
      isCloudinaryConfigured = true;
      console.log("✅ Cloudinary credentials configured successfully!");
    } else {
      console.log("⚠️ Warning: Cloudinary configuration exists but contains default placeholders. Skipping Cloudinary upload.");
    }
  } else {
    console.log("⚠️ Warning: cloudinary-config.json not found. Skipping Cloudinary upload.");
  }
} catch (err) {
  console.error("❌ Error loading Cloudinary config:", err.message);
}

// 3. Tải file Cache cục bộ để tránh upload trùng lặp ảnh
const CACHE_FILE = './cloudinary_cache.json';
let urlCache = {};
if (fs.existsSync(CACHE_FILE)) {
  try {
    urlCache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
  } catch (err) {
    console.error("⚠️ Warning: Failed to parse cloudinary_cache.json, starting with empty cache.");
  }
}

// Hàm lưu cache
function saveCache() {
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(urlCache, null, 2), 'utf8');
  } catch (err) {
    console.error("❌ Error saving cloudinary_cache.json:", err.message);
  }
}

// Hàm tiện ích upload ảnh lên Cloudinary tự động
async function uploadToCloudinary(rawUrl, folderName = 'ticketbox_events') {
  if (!isCloudinaryConfigured || !rawUrl) {
    return rawUrl; // Trả về link gốc nếu Cloudinary chưa cấu hình hoặc URL trống
  }

  // Kiểm tra cache xem đã từng upload ảnh này chưa
  if (urlCache[rawUrl]) {
    return urlCache[rawUrl];
  }

  try {
    console.log(`📤 Uploading image to Cloudinary: ${rawUrl.substring(0, 60)}...`);
    const result = await cloudinary.uploader.upload(rawUrl, {
      folder: folderName
    });
    
    // Lưu vào cache để lần sau dùng lại ngay lập tức
    urlCache[rawUrl] = result.secure_url;
    saveCache();
    
    console.log(`✨ Upload thành công! Link mới: ${result.secure_url}`);
    return result.secure_url;
  } catch (err) {
    console.error(`❌ Lỗi upload Cloudinary: ${err.message}. Sử dụng link gốc làm phương án dự phòng.`);
    return rawUrl; // Trả về link gốc làm dự phòng nếu gặp lỗi
  }
}

// 4. Hàm chuyển đổi từ JSON thô Ticketbox sang cấu trúc chuẩn đồ án của bạn
async function mapTicketboxToMyFirebaseEvent(rawEventJson) {
  // Lấy đối tượng kết quả bên trong từng phần tử
  const result = rawEventJson.data.result;

  // Ánh xạ danh sách suất diễn và hạng vé (schedules)
  const schedules = (result.showings || []).map(showing => {
    const ticketTypes = (showing.ticketTypes || []).map(ticket => {
      // Giả lập số lượng vé: Nếu vé hết (status = "sold_out") thì quantity = 0, ngược lại cho 100 vé mẫu
      const quantity = ticket.status === "sold_out" ? 0 : 100;
      
      return {
        name: ticket.name || "Vé thường",
        price: Number(ticket.price) || 0,
        isVisible: true,
        quantity: quantity
      };
    });

    return {
      date: showing.startTime ? new Date(showing.startTime) : null,
      endDate: showing.endTime ? new Date(showing.endTime) : null,
      ticketTypes: ticketTypes
    };
  });

  // Tự động phân loại category tương ứng với mã thể loại gốc (categoriesV2)
  let category = "Sự kiện khác";
  const cats = result.categoriesV2 || [];
  
  if (cats.length > 0) {
    const rawCat = cats[0];
    switch (rawCat) {
      case "theatersandart":
        category = "Nghệ thuật";
        break;
      case "music":
        category = "Âm nhạc";
        break;
      case "others":
        category = "Sự kiện khác";
        break;
      case "seminarsworkshops":
        category = "Hội thảo";
        break;
      case "sport":
        category = "Thể thao";
        break;
      case "attractionsexperiences":
        category = "Trải nghiệm";
        break;
      default:
        category = "Sự kiện khác";
    }
  } else {
    // Phân loại dự phòng dựa trên từ khóa tiêu đề nếu categoriesV2 trống
    const titleLower = (result.title || "").toLowerCase();
    if (titleLower.includes("concert") || titleLower.includes("liveshow") || titleLower.includes("đêm nhạc")) {
      category = "Âm nhạc";
    } else if (titleLower.includes("kịch") || titleLower.includes("nxnx") || titleLower.includes("sân khấu") || titleLower.includes("nhạc kịch") || titleLower.includes("vở diễn")) {
      category = "Nghệ thuật";
    } else if (titleLower.includes("workshop") || titleLower.includes("hội thảo") || titleLower.includes("hội nghị")) {
      category = "Hội thảo";
    } else if (titleLower.includes("thể thao") || titleLower.includes("championship") || titleLower.includes("vba") || titleLower.includes("đua xe")) {
      category = "Thể thao";
    } else if (titleLower.includes("tour") || titleLower.includes("trải nghiệm") || titleLower.includes("tham quan")) {
      category = "Trải nghiệm";
    }
  }

  // Thực hiện upload ảnh bìa (Banner) và logo ban tổ chức bất đồng bộ
  const imageUrlCloudinary = await uploadToCloudinary(result.bannerURL, 'ticketbox_banners');
  const orgLogoCloudinary = await uploadToCloudinary(result.orgLogoURL, 'ticketbox_organizers');

  return {
    id: "", // Sẽ gán bằng ID tự sinh của document Firestore
    name: result.title || "",
    venueName: result.venue || "",
    address: result.address || "",
    image_url: imageUrlCloudinary,
    description: result.description || "", // Giữ nguyên phần mô tả (không chỉnh sửa ảnh bên trong mô tả)
    category: category,
    isBanner: false,  
    isHot: false,     
    isVisible: true,  
    status: result.status === "sold_out" ? "SOLD_OUT" : "AVAILABLE",
    organizerName: result.orgName || "Ban tổ chức",
    organizerLogo: orgLogoCloudinary,
    schedules: schedules
  };
}

// 5. Hàm chính thực hiện import hàng loạt
async function runImport() {
  try {
    // Đọc file JSON chứa danh sách các sự kiện (ưu tiên file đã gộp)
    const dataPath = fs.existsSync('ticketbox_merged.json') ? 'ticketbox_merged.json' : 'ticketbox_raw.json';
    console.log(`Đang đọc dữ liệu từ file: ${dataPath}`);
    const rawData = fs.readFileSync(dataPath, 'utf8');
    const rawEventsList = JSON.parse(rawData);

    if (!Array.isArray(rawEventsList)) {
      console.error("❌ Lỗi: Nội dung trong file 'ticketbox_raw.json' phải là một mảng dữ liệu dạng [ {}, {}, ... ]");
      return;
    }

    console.log(`Đang xử lý chuyển đổi và upload ảnh cho ${rawEventsList.length} sự kiện...`);

    // Sử dụng Firestore WriteBatch để ghi hàng loạt cực nhanh
    const batch = db.batch();
    const collectionRef = db.collection('events');

    // Chạy tuần tự qua từng sự kiện để tránh nghẽn API Cloudinary và đảm bảo tính tuần tự
    for (let index = 0; index < rawEventsList.length; index++) {
      const rawEvent = rawEventsList[index];
      
      // Chuyển đổi dữ liệu và tự động upload ảnh
      const cleanEventData = await mapTicketboxToMyFirebaseEvent(rawEvent);

      // Tạo Document Reference mới với ID tự sinh
      const docRef = collectionRef.doc();
      cleanEventData.id = docRef.id;

      // Đưa lệnh ghi vào Batch
      batch.set(docRef, cleanEventData);
      
      console.log(`[${index + 1}/${rawEventsList.length}] -> Đã chuẩn bị: ${cleanEventData.name}`);
    }

    console.log("Đang commit toàn bộ dữ liệu lên Firebase Firestore...");
    
    // Gửi toàn bộ Batch lên Firestore trong 1 yêu cầu mạng duy nhất
    await batch.commit();

    console.log("----------------------------------------------------------------");
    console.log(`✨ THÀNH CÔNG: Đã upload ảnh lên Cloudinary và import ${rawEventsList.length} sự kiện lên Firebase!`);
    console.log("----------------------------------------------------------------");

  } catch (error) {
    console.error("❌ Đã xảy ra lỗi trong quá trình import: ", error);
  }
}

runImport();