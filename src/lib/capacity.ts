export function canReserveCapacity(input: {
  eventCapacity: number;
  eventSold: number;
  categoryCapacity: number;
  categorySold: number;
  quantity: number;
}) {
  const values = Object.values(input);
  if (values.some(value => !Number.isInteger(value) || value < 0) || input.quantity < 1) return false;
  return input.eventSold + input.quantity <= input.eventCapacity && input.categorySold + input.quantity <= input.categoryCapacity;
}
