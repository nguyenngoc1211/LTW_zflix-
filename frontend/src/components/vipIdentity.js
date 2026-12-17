// Kiểm tra ngày hết hạn hợp lệ và còn ở tương lai.
export const hasActiveVip = (vipExpiresAt) => {
  const expires = new Date(vipExpiresAt).getTime();
  return Boolean(vipExpiresAt) && Number.isFinite(expires) && expires > Date.now();
};

// Gắn viền avatar theo cùng điều kiện với badge VIP.
export const vipAvatarClass = (vipExpiresAt) => hasActiveVip(vipExpiresAt) ? 'vip-member-avatar' : '';
