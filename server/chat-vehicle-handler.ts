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
   * Process vehicle number query and return appropriate response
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
        needsVehicleSelection: true,
        response: "I'll redirect you to the vehicle selection page where you can choose from your registered vehicles.",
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

    // First check if the vehicle exists in the database at all
    const vehicleExists = await checkVehicleExists(queriedVehicle);
    
    if (!vehicleExists) {
      // Vehicle doesn't exist in database - provide generic response without asking for confirmation
      return {
        needsVehicleSwitch: false,
        needsVehicleSelection: false,
        vehicleNumber: queriedVehicle,
        response: `I couldn't find any challans for vehicle ${queriedVehicle} in our available records.

Is there anything else I can help with? Drive safely!`,
        authorized: false
      };
    }

    // Vehicle exists, now check ownership
    const verification = await verifyVehicleAccess(userId, userCnic, queriedVehicle);

    if (!verification.authorized) {
      return {
        needsVehicleSwitch: false,
        needsVehicleSelection: false,
        vehicleNumber: queriedVehicle,
        response: `I cannot provide information about vehicle ${queriedVehicle} due to privacy and confidentiality policies. I can only show challan details for vehicles registered under your CNIC.

If vehicle ${queriedVehicle} belongs to you, please add it to your vehicle list by going to:
**Settings → Profile Settings → Vehicle Management → Add Vehicle**

Once added, you'll be able to view its challan details.

Would you like me to help you with information about your currently registered vehicles instead?`,
        authorized: false
      };
    }

    // If user owns the vehicle but it's different from current selection
    if (currentVehicle && currentVehicle !== queriedVehicle) {
      return {
        needsVehicleSwitch: true,
        needsVehicleSelection: false,
        vehicleNumber: queriedVehicle,
        response: `I found vehicle ${queriedVehicle} in your registered vehicles. Would you like me to switch to this vehicle to show its challan details?`,
        authorized: true
      };
    }

    // If it's the same vehicle or no vehicle is selected, proceed normally
    return {
      needsVehicleSwitch: false,
      needsVehicleSelection: false,
      vehicleNumber: queriedVehicle,
      response: verification.message || "Vehicle ownership verified. You can ask me about this vehicle's challan details.",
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