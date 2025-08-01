import type { Express } from "express";
import { db } from "./db";
import { challans } from "../shared/schema";
import { eq, like, sql, desc, asc } from "drizzle-orm";
import { verifyVehicleAccess } from "./vehicle-verification";

export function registerDatabaseRoutes(app: Express) {
  // Get all challans with pagination
  app.get("/api/challans", async (req, res) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const offset = (page - 1) * limit;
      const search = req.query.search as string;

      let queryBuilder = db.select().from(challans);
      
      if (search) {
        queryBuilder = db.select().from(challans).where(
          sql`${challans.vehicleNumber} ILIKE ${`%${search}%`} OR 
              ${challans.owner} ILIKE ${`%${search}%`} OR 
              ${challans.violationType} ILIKE ${`%${search}%`}`
        );
      }

      // Execute the query
      const results = await queryBuilder
        .orderBy(desc(challans.createdAt))
        .limit(limit)
        .offset(offset);

      const totalCount = await db
        .select({ count: sql<number>`count(*)` })
        .from(challans);

      res.json({
        data: results,
        pagination: {
          page,
          limit,
          total: totalCount[0].count,
          totalPages: Math.ceil(totalCount[0].count / limit)
        }
      });
    } catch (error) {
      console.error('Error fetching challans:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get challan statistics
  app.get("/api/challans/stats", async (req, res) => {
    try {
      const [totalCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(challans);

      const [paidCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(challans)
        .where(eq(challans.paid, true));

      const [unpaidCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(challans)
        .where(eq(challans.paid, false));

      const [totalPenalty] = await db
        .select({ sum: sql<number>`sum(penalty)` })
        .from(challans);

      const [paidPenalty] = await db
        .select({ sum: sql<number>`sum(penalty)` })
        .from(challans)
        .where(eq(challans.paid, true));

      const violationTypes = await db
        .select({
          type: challans.violationType,
          count: sql<number>`count(*)`,
          avgPenalty: sql<number>`avg(penalty)`
        })
        .from(challans)
        .groupBy(challans.violationType)
        .orderBy(sql`count(*) desc`);

      const topLocations = await db
        .select({
          location: challans.placeOfViolation,
          count: sql<number>`count(*)`
        })
        .from(challans)
        .groupBy(challans.placeOfViolation)
        .orderBy(sql`count(*) desc`)
        .limit(10);

      res.json({
        total: totalCount.count,
        paid: paidCount.count,
        unpaid: unpaidCount.count,
        totalPenalty: totalPenalty.sum || 0,
        paidPenalty: paidPenalty.sum || 0,
        violationTypes,
        topLocations
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get all challans for a specific vehicle number with CNIC verification
  app.get("/api/challans/vehicle/:vehicleNumber", async (req, res) => {
    try {
      const vehicleNumber = req.params.vehicleNumber.toUpperCase().trim();
      const userCnic = req.query.cnic as string;
      console.log(`🔍 Looking for challans for vehicle: "${vehicleNumber}" by user CNIC: ${userCnic}`);
      
      const challansForVehicle = await db
        .select()
        .from(challans)
        .where(eq(challans.vehicleNumber, vehicleNumber))
        .orderBy(desc(challans.createdAt));

      console.log(`📊 Found ${challansForVehicle.length} challans for ${vehicleNumber}`);

      if (challansForVehicle.length === 0) {
        return res.json({
          vehicleNumber,
          challans: [],
          totalChallans: 0,
          paidChallans: 0,
          unpaidChallans: 0,
          totalPenalty: 0,
          authorized: true // No challans found, so no ownership issue
        });
      }

      // Check CNIC ownership if userCnic is provided
      if (userCnic) {
        const firstChallan = challansForVehicle[0];
        if (firstChallan.cnic !== userCnic) {
          console.log(`🚫 CNIC verification failed. User CNIC: ${userCnic}, Vehicle Owner CNIC: ${firstChallan.cnic}`);
          return res.json({
            vehicleNumber,
            challans: [],
            totalChallans: 0,
            paidChallans: 0,
            unpaidChallans: 0,
            totalPenalty: 0,
            authorized: false,
            message: "I'm sorry, I cannot provide information for this vehicle as it contains confidential details registered under a different CNIC. Vehicle information is protected for privacy and security reasons."
          });
        } else {
          console.log(`✅ CNIC verification successful for ${vehicleNumber}`);
        }
      }

      // Always return a success response with authorized challans
      const result = { 
        vehicleNumber,
        challans: challansForVehicle,
        totalChallans: challansForVehicle.length,
        paidChallans: challansForVehicle.filter(c => c.paid).length,
        unpaidChallans: challansForVehicle.filter(c => !c.paid).length,
        totalPenalty: challansForVehicle.reduce((sum, c) => sum + c.penalty, 0),
        authorized: true
      };

      res.json(result);
    } catch (error) {
      console.error('Error fetching vehicle challans:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get specific challan by vehicle number (backward compatibility)
  app.get("/api/challan/:vehicleNumber", async (req, res) => {
    try {
      const vehicleNumber = req.params.vehicleNumber.toUpperCase();
      const [challan] = await db
        .select()
        .from(challans)
        .where(eq(challans.vehicleNumber, vehicleNumber));

      if (!challan) {
        return res.status(404).json({ error: 'Challan not found' });
      }

      res.json(challan);
    } catch (error) {
      console.error('Error fetching challan:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // NEW SECURITY ENHANCEMENT: Get specific challan by challan number with authorization
  app.get("/api/challans/number/:challanNo", async (req, res) => {
    try {
      const challanNo = req.params.challanNo;
      const userCnic = req.query.cnic as string;
      const userId = req.query.userId ? parseInt(req.query.userId as string) : null;
      
      console.log(`🔒 Challan lookup request: ${challanNo} by CNIC: ${userCnic}, User ID: ${userId}`);

      if (!userCnic || !userId) {
        return res.status(400).json({ 
          error: 'User authentication required',
          message: 'CNIC and User ID are required for challan access'
        });
      }

      // Get the challan from database
      const [challan] = await db
        .select()
        .from(challans)
        .where(eq(challans.challanNo, challanNo));

      if (!challan) {
        console.log(`❌ Challan ${challanNo} not found in database`);
        return res.status(404).json({
          error: 'Challan not found',
          message: `I couldn't find any details for challan number ${challanNo}. Could you double-check the number or perhaps tell me which vehicle it's for?`
        });
      }

      // Security Check 1: Verify CNIC ownership
      if (challan.cnic !== userCnic) {
        console.log(`🚫 CNIC mismatch: User ${userCnic} vs Challan owner ${challan.cnic}`);
        return res.status(403).json({
          error: 'Unauthorized access',
          message: 'This challan does not belong to your account. For privacy and security reasons, I can only provide information about challans registered under your CNIC.',
          authorized: false
        });
      }

      // Security Check 2: Verify vehicle is in user's registered list
      try {
        const { storage } = await import("./storage");
        const userVehicles = await storage.getUserVehicles(userId);
        const isVehicleRegistered = userVehicles.some(
          (v) =>
            v.registrationNumber.trim().toUpperCase() ===
            challan.vehicleNumber.trim().toUpperCase(),
        );

        if (!isVehicleRegistered) {
          console.log(`🚫 Vehicle ${challan.vehicleNumber} not in user's registered vehicles list`);
          return res.status(403).json({
            error: 'Vehicle not registered',
            message: 'I can only provide challan information for vehicles that are registered in your account. If you own this vehicle, please add it to your vehicle list by going to: Settings → Vehicle Management → Add Vehicle.',
            authorized: false
          });
        }

        console.log(`✅ Access granted for challan ${challanNo}`);
        
        // Return challan with authorization confirmation
        res.json({
          ...challan,
          authorized: true,
          message: 'Challan details retrieved successfully'
        });

      } catch (storageError) {
        console.error('Error checking vehicle registration:', storageError);
        return res.status(500).json({
          error: 'Internal server error',
          message: 'Unable to verify vehicle registration at this time'
        });
      }

    } catch (error) {
      console.error('Error fetching challan by number:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: 'Unable to process challan lookup request'
      });
    }
  });

  // Update challan payment status
  app.patch("/api/challans/:vehicleNumber/payment", async (req, res) => {
    try {
      const vehicleNumber = req.params.vehicleNumber.toUpperCase();
      const { paid } = req.body;

      const [updated] = await db
        .update(challans)
        .set({ paid: paid === true })
        .where(eq(challans.vehicleNumber, vehicleNumber))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Challan not found' });
      }

      res.json({ message: 'Payment status updated', challan: updated });
    } catch (error) {
      console.error('Error updating payment status:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });
}