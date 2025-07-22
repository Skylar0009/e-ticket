import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Request, Response, NextFunction } from 'express';
import { storage } from './storage';
import { 
  loginSchema, 
  checkCnicSchema, 
  registerSchema, 
  type User 
} from '@shared/schema';
import { z } from 'zod';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-please-change-in-production';

export interface AuthRequest extends Request {
  user?: User;
}

export const authenticateJWT = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    req.user = decoded as User;
    next();
  });
};

export const hashPassword = async (password: string): Promise<string> => {
  const saltRounds = 12;
  return await bcrypt.hash(password, saltRounds);
};

export const comparePassword = async (password: string, hash: string): Promise<boolean> => {
  return await bcrypt.compare(password, hash);
};

export const generateJWT = (user: User): string => {
  return jwt.sign(
    { id: user.id, cnic: user.cnic, fullName: user.fullName },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
};

export const registerAuthRoutes = (app: any) => {
  // Check if CNIC exists
  app.post('/api/auth/check-cnic', async (req: Request, res: Response) => {
    try {
      const { cnic } = checkCnicSchema.parse(req.body);
      const user = await storage.getUserByCnic(cnic);
      
      res.json({ exists: !!user });
    } catch (error: any) {
      console.error('Check CNIC error:', error);
      
      if (error.name === 'ZodError') {
        const firstError = error.errors[0];
        return res.status(400).json({ error: firstError.message });
      }
      
      res.status(400).json({ error: 'Invalid CNIC format' });
    }
  });

  // Login endpoint
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const { cnic, password } = loginSchema.parse(req.body);
      
      const user = await storage.getUserByCnic(cnic);
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const isValidPassword = await comparePassword(password, user.password);
      if (!isValidPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const token = generateJWT(user);
      
      res.json({ 
        token, 
        user: { 
          id: user.id, 
          cnic: user.cnic, 
          fullName: user.fullName, 
          phoneNumber: user.phoneNumber 
        } 
      });
    } catch (error: any) {
      console.error('Login error:', error);
      
      if (error.name === 'ZodError') {
        const firstError = error.errors[0];
        return res.status(400).json({ error: firstError.message });
      }
      
      res.status(400).json({ error: 'Invalid request data' });
    }
  });

  // Register endpoint
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const { cnic, fullName, phoneNumber, password, confirmPassword } = registerSchema.parse(req.body);
      
      // Check if user already exists
      const existingUser = await storage.getUserByCnic(cnic);
      if (existingUser) {
        return res.status(409).json({ error: 'User already exists' });
      }

      // Hash password
      const hashedPassword = await hashPassword(password);
      
      // Create user
      const newUser = await storage.createUser({
        cnic,
        fullName,
        phoneNumber,
        password: hashedPassword
      });

      const token = generateJWT(newUser);
      
      res.status(201).json({ 
        token, 
        user: { 
          id: newUser.id, 
          cnic: newUser.cnic, 
          fullName: newUser.fullName, 
          phoneNumber: newUser.phoneNumber 
        } 
      });
    } catch (error: any) {
      console.error('Registration error:', error);
      
      if (error.name === 'ZodError') {
        const firstError = error.errors[0];
        return res.status(400).json({ error: firstError.message });
      }
      
      res.status(400).json({ error: 'Invalid request data' });
    }
  });

  // Verify token endpoint
  app.get('/api/auth/verify', authenticateJWT, (req: AuthRequest, res: Response) => {
    res.json({ 
      user: { 
        id: req.user?.id, 
        cnic: req.user?.cnic, 
        fullName: req.user?.fullName,
        phoneNumber: req.user?.phoneNumber
      } 
    });
  });

  // Update profile endpoint
  app.put('/api/auth/update-profile', authenticateJWT, async (req: AuthRequest, res: Response) => {
    try {
      const updateSchema = z.object({
        fullName: z.string().min(2, 'Full name must be at least 2 characters'),
        phoneNumber: z.string().min(10, 'Phone number must be at least 10 digits'),
      });

      const { fullName, phoneNumber } = updateSchema.parse(req.body);
      
      const updatedUser = await storage.updateUser(req.user!.id, {
        fullName,
        phoneNumber,
      });

      res.json({ 
        user: { 
          id: updatedUser.id, 
          cnic: updatedUser.cnic, 
          fullName: updatedUser.fullName, 
          phoneNumber: updatedUser.phoneNumber 
        } 
      });
    } catch (error: any) {
      console.error('Profile update error:', error);
      
      if (error.name === 'ZodError') {
        const firstError = error.errors[0];
        return res.status(400).json({ error: firstError.message });
      }
      
      res.status(400).json({ error: 'Invalid request data' });
    }
  });
};