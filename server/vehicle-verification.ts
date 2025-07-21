import { db } from "./db";
import { challans, vehicles } from "../shared/schema";
import { eq } from "drizzle-orm";

export interface VehicleVerificationResult {
  authorized: boolean;
  isOwner: boolean;
  isRegistered: boolean;
  message?: string;
}

/**
 * Verify if a user can access vehicle challan information
 * Checks both registered vehicles and CNIC matching in challans
 */
export async function verifyVehicleAccess(
  userId: number,
  userCnic: string,
  vehicleNumber: string
): Promise<VehicleVerificationResult> {
  try {
    // First check if user has this vehicle registered
    const registeredVehicle = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.userId, userId))
      .where(eq(vehicles.registrationNumber, vehicleNumber))
      .limit(1);

    const isRegistered = registeredVehicle.length > 0;

    // Check if there are any challans for this vehicle
    const vehicleChallans = await db
      .select()
      .from(challans)
      .where(eq(challans.vehicleNumber, vehicleNumber))
      .limit(1);

    if (vehicleChallans.length === 0) {
      return {
        authorized: true,
        isOwner: isRegistered,
        isRegistered,
        message: "No challans found for this vehicle"
      };
    }

    // Check CNIC ownership through challans
    const challanCnic = vehicleChallans[0].cnic;
    const isOwner = challanCnic === userCnic;

    if (!isOwner && !isRegistered) {
      return {
        authorized: false,
        isOwner: false,
        isRegistered: false,
        message: "I'm sorry, I cannot provide information for this vehicle as it contains confidential details registered under a different CNIC. Vehicle information is protected for privacy and security reasons."
      };
    }

    return {
      authorized: true,
      isOwner,
      isRegistered,
      message: isRegistered 
        ? "Vehicle is registered under your account"
        : "Vehicle ownership verified through CNIC"
    };

  } catch (error) {
    console.error("Error verifying vehicle access:", error);
    return {
      authorized: false,
      isOwner: false,
      isRegistered: false,
      message: "Error verifying vehicle ownership"
    };
  }
}

/**
 * Check if a vehicle number exists in the challans database
 */
export async function checkVehicleExists(vehicleNumber: string): Promise<boolean> {
  try {
    const results = await db
      .select()
      .from(challans)
      .where(eq(challans.vehicleNumber, vehicleNumber))
      .limit(1);
    
    return results.length > 0;
  } catch (error) {
    console.error("Error checking vehicle existence:", error);
    return false;
  }
}

/**
 * Get vehicle owner CNIC from challans
 */
export async function getVehicleOwnerCnic(vehicleNumber: string): Promise<string | null> {
  try {
    const results = await db
      .select({ cnic: challans.cnic })
      .from(challans)
      .where(eq(challans.vehicleNumber, vehicleNumber))
      .limit(1);
    
    return results.length > 0 ? results[0].cnic : null;
  } catch (error) {
    console.error("Error getting vehicle owner CNIC:", error);
    return null;
  }
}