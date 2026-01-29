import { ParsedQs } from 'qs';

/**
 * Safely extracts a string value from Express query parameters
 * @param value - Query parameter that can be string, string[], ParsedQs, mixed array, or undefined
 * @returns A string value (empty string if undefined)
 */
export function getQueryParam(
  value: string | ParsedQs | string[] | ParsedQs[] | (string | ParsedQs)[] | undefined
): string {
  if (value === undefined || value === null) {
    return '';
  }
  
  if (typeof value === 'string') {
    return value;
  }
  
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '';
    }
    const first = value[0];
    if (typeof first === 'string') {
      return first;
    }
    return '';
  }
  
  return '';
}

/**
 * Safely extracts a numeric value from Express query parameters
 * @param value - Query parameter
 * @param defaultValue - Default value if parsing fails
 * @returns A number value
 */
export function getQueryParamAsNumber(
  value: string | ParsedQs | string[] | ParsedQs[] | (string | ParsedQs)[] | undefined,
  defaultValue: number = 0
): number {
  const strValue = getQueryParam(value);
  const parsed = parseInt(strValue, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}