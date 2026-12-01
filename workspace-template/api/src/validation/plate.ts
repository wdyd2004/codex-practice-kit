// 차량 번호 형식 검사
// 예: 12가3456
export function normalizePlate(plate: string): string {
  return plate.replace(/\s+/g, '');
}

export function isValidPlate(plate: string): boolean {
  return /^\d{2}[가-힣]\d{4}$/.test(normalizePlate(plate));
}
