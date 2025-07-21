import type { Express } from "express";
import { db } from "./db";
import { challans } from "../shared/schema";
import { eq, like, sql, desc, asc } from "drizzle-orm";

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

  // Get all challans for a specific vehicle number
  app.get("/api/challans/vehicle/:vehicleNumber", async (req, res) => {
    try {
      const vehicleNumber = req.params.vehicleNumber.toUpperCase().trim();
      console.log(`Looking for challans for vehicle: "${vehicleNumber}"`);
      
      const challansForVehicle = await db
        .select()
        .from(challans)
        .where(eq(challans.vehicleNumber, vehicleNumber))
        .orderBy(desc(challans.createdAt));

      console.log(`Found ${challansForVehicle.length} challans for ${vehicleNumber}`);

      // Always return a success response, even if no challans found
      const result = { 
        vehicleNumber,
        challans: challansForVehicle,
        totalChallans: challansForVehicle.length,
        paidChallans: challansForVehicle.filter(c => c.paid).length,
        unpaidChallans: challansForVehicle.filter(c => !c.paid).length,
        totalPenalty: challansForVehicle.reduce((sum, c) => sum + c.penalty, 0)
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