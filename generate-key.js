const crypto = require('crypto');
const LICENSE_SALT = 'AntigravityAutoposterSecretSalt2026';

function generateLicenseKey(machineId) {
  const cleanId = machineId.trim().toUpperCase();
  const hash = crypto.createHash('sha256').update(cleanId + LICENSE_SALT).digest('hex').toUpperCase();
  
  // Lấy 16 ký tự đầu và định dạng thành XXXX-XXXX-XXXX-XXXX
  const part1 = hash.substring(0, 4);
  const part2 = hash.substring(4, 8);
  const part3 = hash.substring(8, 12);
  const part4 = hash.substring(12, 16);
  return `${part1}-${part2}-${part3}-${part4}`;
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.log('================================================================');
  console.log('LỖI: Vui lòng cung cấp Mã máy (Machine ID).');
  console.log('Cách chạy: node generate-key.js <MACHINE_ID>');
  console.log('Ví dụ: node generate-key.js A1B2-C3D4-E5F6');
  console.log('================================================================');
  process.exit(1);
}

const machineId = args[0];
const key = generateLicenseKey(machineId);

console.log('================================================================');
console.log('         CÔNG CỤ TẠO MÃ KÍCH HOẠT BẢN QUYỀN (LICENSE KEY)       ');
console.log('================================================================');
console.log('MÃ MÁY (MACHINE ID)   :', machineId.toUpperCase());
console.log('KHÓA KÍCH HOẠT (KEY)  :', key);
console.log('================================================================');
console.log('Trạng thái            : Khóa vĩnh viễn cho thiết bị này.');
console.log('================================================================');
