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

      let query = db.select().from(challans);
      
      if (search) {
        query = db.select().from(challans).where(
          sql`${challans.vehicleNumber} ILIKE ${`%${search}%`} OR 
              ${challans.owner} ILIKE ${`%${search}%`} OR 
              ${challans.violationType} ILIKE ${`%${search}%`}`
        );
      }

      const results = await query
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
      const userCnic = req.query.cnic as string;
      
      const [challan] = await db
        .select()
        .from(challans)
        .where(eq(challans.vehicleNumber, vehicleNumber));

      if (!challan) {
        return res.status(404).json({ error: 'Challan not found' });
      }

      // Verify CNIC ownership if userCnic is provided
      if (userCnic && challan.cnic !== userCnic) {
        return res.status(403).json({ 
          error: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential." 
        });
      }

      res.json(challan);
    } catch (error) {
      console.error('Error fetching challan:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get specific challan by challan number
  app.get("/api/challan/number/:challanNumber", async (req, res) => {
    try {
      const challanNumber = req.params.challanNumber;
      const userCnic = req.query.cnic as string;
      
      const [challan] = await db
        .select()
        .from(challans)
        .where(eq(challans.challanNo, challanNumber));

      if (!challan) {
        return res.status(404).json({ 
          error: "Due to privacy and security policies I cannot display challan information for the specified challan number, because it's confidential." 
        });
      }

      // Verify CNIC ownership
      if (!userCnic || challan.cnic !== userCnic) {
        return res.status(403).json({ 
          error: "Due to privacy and security policies I cannot display challan information for the specified challan number, because it's confidential." 
        });
      }

      res.json(challan);
    } catch (error) {
      console.error('Error fetching challan by number:', error);
      res.status(500).json({ error: 'Internal server error' });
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