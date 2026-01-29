declare global {
  namespace Express {
    interface Request {
      user: {
        id: number;
        microsoftId: string;
        userTypes: string[];
        officeId?: number; 
      };
    }
  }
}

export {};
