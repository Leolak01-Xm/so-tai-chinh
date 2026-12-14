export const APP_VERSION = '1.0.0';
export const DB_NAME = 'qlct_personal_finance_db';
export const DB_VERSION = 1;

export const FUND_TYPES = [
  { value: 'cash', label: 'Tiền mặt' },
  { value: 'salary', label: 'Lương / Ngân hàng' },
  { value: 'saving', label: 'Tiết kiệm' },
  { value: 'family', label: 'Chi tiêu gia đình' },
  { value: 'living', label: 'Sinh hoạt hằng ngày' },
  { value: 'emergency', label: 'Quỹ dự phòng' },
  { value: 'investment', label: 'Đầu tư' },
  { value: 'other', label: 'Khác' }
];

export const FUND_PRESETS = [
  { name: 'Quỹ tiền mặt', fundType: 'cash', purpose: 'Chi tiêu trực tiếp hằng ngày', color: '#0d9488', icon: 'wallet' },
  { name: 'Quỹ lương', fundType: 'salary', purpose: 'Nhận lương và phân bổ chi tiêu', color: '#2563eb', icon: 'bank' },
  { name: 'Quỹ tiết kiệm', fundType: 'saving', purpose: 'Tích lũy mục tiêu dài hạn', color: '#059669', icon: 'piggy' },
  { name: 'Quỹ chi tiêu gia đình', fundType: 'family', purpose: 'Sinh hoạt chung của gia đình', color: '#7c3aed', icon: 'home' },
  { name: 'Quỹ ăn uống', fundType: 'living', purpose: 'Cơm, thực phẩm, cà phê hằng ngày', color: '#ea580c', icon: 'utensils' },
  { name: 'Quỹ đi lại, xăng xe', fundType: 'living', purpose: 'Xăng xe, gửi xe, bảo dưỡng', color: '#0284c7', icon: 'car' },
  { name: 'Quỹ mua sắm', fundType: 'living', purpose: 'Đồ dùng cá nhân, quần áo', color: '#db2777', icon: 'bag' },
  { name: 'Quỹ dự phòng', fundType: 'emergency', purpose: 'Phòng trường hợp khẩn cấp', color: '#d97706', icon: 'shield' }
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  { id: 'cat_exp_food', name: 'Ăn uống', type: 'expense', icon: 'utensils', color: '#f97316', isDefault: true, sortOrder: 1 },
  { id: 'cat_exp_transport', name: 'Đi lại, xăng xe', type: 'expense', icon: 'car', color: '#0284c7', isDefault: true, sortOrder: 2 },
  { id: 'cat_exp_housing', name: 'Nhà ở, điện, nước', type: 'expense', icon: 'home', color: '#7c3aed', isDefault: true, sortOrder: 3 },
  { id: 'cat_exp_telecom', name: 'Điện thoại, Internet', type: 'expense', icon: 'wifi', color: '#2563eb', isDefault: true, sortOrder: 4 },
  { id: 'cat_exp_shopping', name: 'Mua sắm', type: 'expense', icon: 'bag', color: '#ec4899', isDefault: true, sortOrder: 5 },
  { id: 'cat_exp_family', name: 'Gia đình', type: 'expense', icon: 'users', color: '#0d9488', isDefault: true, sortOrder: 6 },
  { id: 'cat_exp_health', name: 'Sức khỏe', type: 'expense', icon: 'heart', color: '#ef4444', isDefault: true, sortOrder: 7 },
  { id: 'cat_exp_entertainment', name: 'Giải trí', type: 'expense', icon: 'film', color: '#a855f7', isDefault: true, sortOrder: 8 },
  { id: 'cat_exp_travel', name: 'Du lịch', type: 'expense', icon: 'plane', color: '#06b6d4', isDefault: true, sortOrder: 9 },
  { id: 'cat_exp_education', name: 'Học tập', type: 'expense', icon: 'book', color: '#3b82f6', isDefault: true, sortOrder: 10 },
  { id: 'cat_exp_gifts', name: 'Hiếu hỷ, quà tặng', type: 'expense', icon: 'gift', color: '#e11d48', isDefault: true, sortOrder: 11 },
  { id: 'cat_exp_other', name: 'Các khoản chi khác', type: 'expense', icon: 'tag', color: '#64748b', isDefault: true, sortOrder: 12 }
];

export const DEFAULT_INCOME_CATEGORIES = [
  { id: 'cat_inc_salary', name: 'Lương', type: 'income', icon: 'briefcase', color: '#10b981', isDefault: true, sortOrder: 1 },
  { id: 'cat_inc_bonus', name: 'Thưởng', type: 'income', icon: 'award', color: '#059669', isDefault: true, sortOrder: 2 },
  { id: 'cat_inc_freelance', name: 'Làm thêm', type: 'income', icon: 'sparkles', color: '#0d9488', isDefault: true, sortOrder: 3 },
  { id: 'cat_inc_business', name: 'Kinh doanh', type: 'income', icon: 'store', color: '#0284c7', isDefault: true, sortOrder: 4 },
  { id: 'cat_inc_interest', name: 'Lãi tiết kiệm', type: 'income', icon: 'trendingUp', color: '#2563eb', isDefault: true, sortOrder: 5 },
  { id: 'cat_inc_other', name: 'Thu nhập khác', type: 'income', icon: 'coins', color: '#16a34a', isDefault: true, sortOrder: 6 }
];

export const COLOR_PALETTE = [
  '#0f766e', '#0d9488', '#10b981', '#059669',
  '#0284c7', '#2563eb', '#4f46e5', '#7c3aed',
  '#db2777', '#e11d48', '#ef4444', '#f97316',
  '#d97706', '#ca8a04', '#475569', '#64748b'
];

export const CATEGORY_ICON_CHOICES = [
  'utensils', 'car', 'home', 'wifi', 'bag', 'users', 'heart', 'film',
  'plane', 'book', 'gift', 'tag', 'briefcase', 'award', 'sparkles',
  'store', 'trendingUp', 'coins', 'wallet', 'bank', 'piggy', 'shield',
  'coffee', 'zap'
];

export const TX_TYPE_LABELS = {
  income: 'Thu nhập',
  expense: 'Chi tiêu',
  transfer: 'Chuyển quỹ',
  adjustment: 'Điều chỉnh số dư'
};
