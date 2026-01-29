import { Response } from 'express';

export interface ValidationResult {
  isValid: boolean;
  error?: string;
}

export class ValidationError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export const validateFields = (body: any, allowedFields: string[]): void => {
  const providedFields = Object.keys(body);
  const invalidFields = providedFields.filter(field => !allowedFields.includes(field));
  
  if (invalidFields.length > 0) {
    throw new ValidationError(400, 
      `Invalid field(s) provided: ${invalidFields.join(', ')}. Allowed fields are: ${allowedFields.join(', ')}`
    );
  }
};

export const validateRequiredString = (value: any, fieldName: string): string => {
  if (!value || typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(400, 
      `Missing or invalid required field: ${fieldName} must be a non-empty string.`
    );
  }
  return value.trim();
};

export const validateOptionalString = (value: any, fieldName: string): string | undefined => {
  if (value === undefined) return undefined;
  
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(400, 
      `Invalid field: ${fieldName} must be a non-empty string if provided.`
    );
  }
  return value.trim();
};

export const validateRequiredInteger = (value: any, fieldName: string, min: number = 0): number => {
  if (value === undefined || value === null) {
    throw new ValidationError(400, 
      `Missing required field: ${fieldName} must be provided.`
    );
  }
  
  const parsed = parseInt(value);
  if (isNaN(parsed)) {
    throw new ValidationError(400, 
      `Invalid field value: ${fieldName} must be a valid integer.`
    );
  }
  
  if (parsed < min) {
    throw new ValidationError(400, 
      `Invalid field value: ${fieldName} must be ${min === 0 ? 'non-negative' : `>= ${min}`}.`
    );
  }
  
  return parsed;
};

export const validateOptionalInteger = (value: any, fieldName: string, min: number = 0): number | undefined => {
  if (value === undefined) return undefined;
  
  const parsed = parseInt(value);
  if (isNaN(parsed)) {
    throw new ValidationError(400, 
      `Invalid field value: ${fieldName} must be a valid integer if provided.`
    );
  }
  
  if (parsed < min) {
    throw new ValidationError(400, 
      `Invalid field value: ${fieldName} must be ${min === 0 ? 'non-negative' : `>= ${min}`} if provided.`
    );
  }
  
  return parsed;
};

export const validateItemAttributes = (attributes: any): Array<{ itemTypeAttributeName: string; value: string }> => {
  if (attributes === undefined) return [];
  
  if (!Array.isArray(attributes)) {
    throw new ValidationError(400, 'Invalid field type: itemAttributes must be an array if provided.');
  }
  
  return attributes.map((attr, index) => {
    if (!attr || typeof attr !== 'object') {
      throw new ValidationError(400, `Invalid itemAttributes[${index}]: each attribute must be an object.`);
    }
    
    const itemTypeAttributeName = validateRequiredString(
      attr.itemTypeAttributeName, 
      `itemAttributes[${index}].itemTypeAttributeName`
    );
    
    const value = validateRequiredString(
      attr.value, 
      `itemAttributes[${index}].value`
    );
    
    return { itemTypeAttributeName, value };
  });
};

export const handleValidationError = (error: any, res: Response, defaultMessage: string): void => {
  if (error instanceof ValidationError) {
    res.status(error.statusCode).json({ error: error.message });
  } else {
    console.error(defaultMessage, error);
    res.status(500).json({
      error: `${defaultMessage}: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};

export const validateOfficeAccess = (officeId: number | undefined): number => {
  if (!officeId) {
    throw new ValidationError(400,
      'User office ID is missing. Please ensure you are assigned to an office.'
    );
  }
  return officeId;
};

/**
 * Validates required barcode format
 * Format: 3-50 alphanumeric characters, hyphens, underscores
 * Normalizes to uppercase for case-insensitive lookups
 */
export const validateBarcode = (value: any, fieldName: string = 'barcode'): string => {
  const barcode = validateRequiredString(value, fieldName);

  const barcodeRegex = /^[A-Za-z0-9_-]{3,50}$/;

  if (!barcodeRegex.test(barcode)) {
    throw new ValidationError(400,
      `Invalid ${fieldName}: must be 3-50 characters (letters, numbers, hyphens, underscores only)`
    );
  }

  return barcode.toUpperCase(); // Normalize for case-insensitive lookups
};

