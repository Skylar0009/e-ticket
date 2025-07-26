import { verifyVehicleAccess, checkVehicleExists, getVehicleOwnerCnic } from "./vehicle-verification";

/**
 * Enhanced chat handler for vehicle number queries with ownership verification
 */
export class ChatVehicleHandler {

  /**
   * Check if user message contains a vehicle number query
   */
  static containsVehicleNumber(message: string): string | null {
    // Pakistani vehicle number pattern: ABC 1234 or AB 123
    const vehiclePattern = /\b[A-Z]{2,3}\s?\d{3,4}\b/gi;
    const matches = message.match(vehiclePattern);
    return matches ? matches[0].toUpperCase().trim() : null;
  }

  /**
   * Check if user is asking about "another vehicle" generically
   */
  static isGenericVehicleRequest(message: string): boolean {
    const genericPatterns = [
      /another vehicle/i,
      /different vehicle/i,
      /other vehicle/i,
      /switch vehicle/i,
      /change vehicle/i,
      /select vehicle/i,
      /choose vehicle/i
    ];
    
    return genericPatterns.some(pattern => pattern.test(message));
  }

  /**
   * Process vehicle number query with exact user requirements:
   * 1. Check CNIC ownership first
   * 2. Then check if vehicle is in user's registered list
   * 3. ONLY show details if BOTH conditions are met
   * 4. NEVER ask questions if vehicle is in user's list
   */
  static async processVehicleQuery(
    message: string,
    userId: number,
    userCnic: string,
    currentVehicle?: string
  ): Promise<{
    needsVehicleSwitch: boolean;
    needsVehicleSelection: boolean;
    vehicleNumber?: string;
    response: string;
    authorized: boolean;
  }> {
    // Check for generic "another vehicle" requests first
    if (this.isGenericVehicleRequest(message)) {
      return {
        needsVehicleSwitch: false,
        needsVehicleSelection: false,
        response: "Do you want to know about another vehicle? (Yes or No)",
        authorized: true
      };
    }

    const queriedVehicle = this.containsVehicleNumber(message);

    if (!queriedVehicle) {
      return {
        needsVehicleSwitch: false,
        needsVehicleSelection: false,
        response: "I didn't find a vehicle number in your message. Please provide a vehicle number in format ABC 1234.",
        authorized: false
      };
    }

    console.log(`🚗 PROCESSING VEHICLE QUERY: ${queriedVehicle} for user ${userId} (CNIC: ${userCnic})`);

    // STEP 1: Check CNIC ownership first
    const verification = await verifyVehicleAccess(userId, userCnic, queriedVehicle);
    console.log(`🔍 CNIC VERIFICATION:`, verification);

    // If user doesn't own the vehicle by CNIC, deny access immediately
    if (!verification.isOwner) {
      console.log(`🚫 ACCESS DENIED - User does not own vehicle ${queriedVehicle} by CNIC`);
      return {
        needsVehicleSwitch: false,
        needsVehicleSelection: false,
        vehicleNumber: queriedVehicle,
        response: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential.",
        authorized: false
      };
    }

    // STEP 2: Check if vehicle is in user's registered vehicle list
    const { storage } = await import("./storage");
    const userVehicles = await storage.getUserVehicles(userId);
    const isInVehicleList = userVehicles.some(v => v.registrationNumber.trim().toUpperCase() === queriedVehicle.trim().toUpperCase());
    
    console.log(`📋 VEHICLE LIST CHECK: ${isInVehicleList ? 'IN LIST' : 'NOT IN LIST'}`);

    // If owned by CNIC but NOT in vehicle list, don't show details
    if (!isInVehicleList) {
      console.log(`🚫 ACCESS DENIED - Vehicle ${queriedVehicle} owned by CNIC but not in vehicle list`);
      return {
        needsVehicleSwitch: false,
        needsVehicleSelection: false,
        vehicleNumber: queriedVehicle,
        response: "I can only provide challan information for vehicles that are registered in your account. If you own this vehicle, please add it to your vehicle list by going to: Settings → Vehicle Management → Add Vehicle.",
        authorized: false
      };
    }

    // BOTH conditions met: owned by CNIC AND in vehicle list
    console.log(`✅ FULL ACCESS GRANTED - Vehicle ${queriedVehicle} owned and registered`);

    // If it's a different vehicle from current selection, switch without asking
    if (currentVehicle && currentVehicle !== queriedVehicle) {
      console.log(`🔄 AUTO-SWITCHING from ${currentVehicle} to ${queriedVehicle}`);
      return {
        needsVehicleSwitch: true,
        needsVehicleSelection: false,
        vehicleNumber: queriedVehicle,
        response: `Switching to vehicle ${queriedVehicle}. Here are your challan details:`,
        authorized: true
      };
    }

    // Same vehicle or no vehicle selected - proceed directly
    return {
      needsVehicleSwitch: false,
      needsVehicleSelection: false,
      vehicleNumber: queriedVehicle,
      response: `Here are the challan details for vehicle ${queriedVehicle}:`,
      authorized: true
    };
  }

  /**
   * Generate appropriate response for vehicle switch request
   */
  static generateSwitchResponse(vehicleNumber: string, authorized: boolean): string {
    if (!authorized) {
      return `I cannot switch to vehicle ${vehicleNumber} as you are not authorized to view its details. The vehicle is registered under a different CNIC.`;
    }

    return `Perfect! I'm now showing details for vehicle ${vehicleNumber}. I have verified your ownership and you can ask me about any challan information for this vehicle.`;
  }
}

/**
 * Enhanced system prompt for vehicle verification
 */
export const VEHICLE_VERIFICATION_PROMPT = `
You are an E-Challan Assistant with enhanced vehicle ownership verification. When users mention vehicle numbers:

1. **Vehicle Number Detection**: Automatically detect Pakistani vehicle numbers (format: ABC 1234 or AB 123)

2. **Ownership Verification**: 
   - Only show challan details for vehicles the user owns (matching CNIC)
   - For unauthorized vehicles, politely decline and explain privacy protection
   - Guide users to add vehicles to their account if they own them

3. **Vehicle Switching**:
   - If user asks about a different vehicle they own, ask if they want to switch
   - Wait for confirmation before switching vehicles
   - Confirm the switch and show available challan information

4. **Response Guidelines**:
   - Always be polite and helpful
   - Explain security measures positively (protecting user privacy)
   - Provide clear next steps when access is denied
   - Use plain English, avoid technical terms

5. **Confidentiality**:
   - Never show challan details for unauthorized vehicles
   - Explain that vehicle information is confidential
   - Guide users to proper channels for vehicle registration

Remember: Security and privacy protection is paramount. Only show information the user is authorized to see.
`;