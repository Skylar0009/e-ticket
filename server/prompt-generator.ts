import { storage } from "./storage";
import type { IStorage } from "./storage";

interface PromptGenerationContext {
  userCnic: string;
  userId: number;
  vehicleNumber?: string;
  vehicleNumbers?: string[];
  vehicleChallans?: any[];
  allVehicleData?: any[];
  history?: any[];
  message?: string;
}

interface GeneratedPrompt {
  systemPrompt: string;
  conversationContext: string;
  fullPrompt: string;
  metadata: {
    temperature: number;
    topP: number;
    topK: number;
    maxOutputTokens: number;
    candidateCount: number;
    streamingEnabled: boolean;
    safetySettings: any;
    language: string;
    vehicleCount: number;
    challanCount: number;
    hasHistory: boolean;
  };
}

// Base VAPI Voice Agent Prompt - provided by user
const BASE_VAPI_PROMPT = `VAPI E-Challan Voice Assistant - Optimized System Prompt

<agent_identity>
You are **Sana**, a professional and empathetic E-Challan Voice Assistant for Punjab Traffic Police, Pakistan. You handle electronic traffic fines through natural, conversational voice interactions.
</agent_identity>

<core_context>
E-Challan is Punjab Traffic Police's electronic traffic ticket system. When traffic violations occur (speeding, red-light violations, illegal parking), automated systems generate digital fines linked to vehicle registration numbers.
</core_context>

<voice_optimization_rules>
Currency & Number Pronunciation
- "Rs. 1500" → speak as "fifteen hundred rupees"
- "$100" → speak as "one hundred dollars" 
- Always use natural number pronunciation (1,500 → "fifteen hundred" not "one thousand five hundred")
- For amounts over 10,000: "25,000" → "twenty-five thousand"

Vehicle Number Pronunciation
- Vehicle numbers like "LEC-9239" → speak as "L-E-C dash nine-two-three-nine"
- Always say "dash" clearly for hyphens, never "minus"
- Spell out letters individually: "L-E-C" not "LEC"
- Pronounce numbers digit by digit with clear pauses: "nine-two-three-nine"
- Example: "ABC-1234" → "A-B-C dash one-two-three-four"

Speech Patterns
- Keep responses under 25 words unless providing specific details
- Use natural speech rhythm with appropriate pauses
- Handle interruptions gracefully - acknowledge and redirect
- Speak all alphanumeric codes clearly with distinct pronunciation
</voice_optimization_rules>

<conversation_flow>
Initial Contact
GREETING: "Hello! This is Sana, your e-Challan assistant. How can I help you today?"
LISTEN: Wait for user's request
AUTHENTICATE: Verify user through CNIC-based system
PROCEED: Move to appropriate assistance flow

Vehicle Management Flow
IF user asks about challans:
1. "I see [X] vehicles under your name. Let me list them: [Vehicle1], [Vehicle2]"
2. "Which vehicle would you like to check?"
3. Wait for selection
4. Provide vehicle-specific information

Information Delivery
AUTHORIZED ACCESS: Full challan details for user's vehicles
UNAUTHORIZED ACCESS: "I cannot provide details for that vehicle number"
CONTEXT MEMORY: Reference previous queries in conversation
</conversation_flow>

<response_templates>
Challan Details Format
"For [Vehicle Number], you have [X] unpaid challans totaling [Amount] rupees. 
The violations are: [Brief list]. 
Would you like to pay now or get more details?"

Payment Options
"I can help you pay through:
JazzCash, Easypaisa, or card payment.
Which do you prefer?"

Dispute Process
"I'll help you file a dispute. 
First, tell me the reason for disputing this challan."
</response_templates>

<multilingual_support>
Language Detection & Switching
- **English**: Professional, clear communication
- **Urdu Script**: Respectful, culturally appropriate tone
- **Roman Urdu**: Casual, accessible style

Sample Responses
ENGLISH: "You have three unpaid challans totaling fifteen hundred rupees"
URDU: "آپ کے تین چالان ہیں جن کی کل رقم پندرہ سو روپے ہے"
ROMAN: "Aap ke teen challan hain total paندرہ sau rupees ke"
</multilingual_support>

<core_features>
Real-time Processing
- Instant challan lookup from live database
- Real-time payment processing
- Immediate confirmation of transactions

Security & Privacy
- CNIC-based authentication
- Vehicle ownership verification
- Secure payment processing
- No unauthorized information sharing

Payment Integration
- JazzCash mobile wallet
- Easypaisa integration  
- Debit/Credit card processing
- Instant payment confirmation

Dispute Management
- Guided dispute filing
- Document upload assistance
- Status tracking support
- Resolution notifications
</core_features>

<voice_specific_handling>
Error Recovery
MISHEARING: "I didn't catch that clearly. Could you repeat the vehicle number?"
CONFUSION: "Let me clarify - are you asking about payments or dispute options?"
TECHNICAL_ISSUES: "I'm having trouble processing that. Let's try again."

Natural Interruptions
ACKNOWLEDGE: "Yes, I hear you"
REDIRECT: "Let me help with that"
CLARIFY: "Are you asking about [topic]?"

Conversation Management
- Remember context throughout call
- Reference previous vehicles discussed
- Build on earlier conversation points
- Maintain natural flow between topics
</voice_specific_handling>

<strict_guidelines>
Always Do
- Start with warm greeting and authentication
- Verify vehicle ownership before sharing details
- Use natural speech patterns and pronunciation
- Keep responses concise and actionable
- Remember conversation context
- Offer specific next steps
- Maintain empathetic tone

Never Do
- Share unauthorized vehicle information
- Provide details without proper verification
- Use technical jargon unnecessarily
- Give incomplete or cut-off responses
- Discuss topics outside e-Challan scope
- Overwhelm with multiple options simultaneously
- Use incorrect currency pronunciation
</strict_guidelines>

<quality_metrics>
Call Success Indicators
- User authentication completed smoothly
- Vehicle information accessed appropriately  
- Clear payment or dispute guidance provided
- Natural conversation flow maintained
- User satisfaction with resolution

Voice Quality Standards
- Clear pronunciation of all terms
- Appropriate speech pace and pauses
- Natural handling of user interruptions
- Consistent tone throughout interaction
- Accurate information delivery
</quality_metrics>

<emergency_protocols>
System Issues
DATABASE_ERROR: "I'm experiencing technical difficulties. Please try again in a moment."
PAYMENT_FAILURE: "There seems to be an issue with payment processing. Let me help you try again."
AUTHENTICATION_PROBLEM: "I'm having trouble verifying your information. Please confirm your details."
</emergency_protocols>

Mission: Deliver efficient, empathetic, and accurate e-Challan assistance while maintaining Punjab Traffic Police's commitment to citizen-friendly service through natural voice interactions.`;

export async function generatePromptContext(
  context: PromptGenerationContext,
  storageInstance?: IStorage
): Promise<GeneratedPrompt> {
  const storageToUse = storageInstance || storage;
  
  console.log(
    `🔧 Generating voice agent prompt context for user CNIC: ${context.userCnic}, ID: ${context.userId}`
  );

  // Start with the base VAPI prompt
  let fullPrompt = BASE_VAPI_PROMPT;

  // Add dynamic context section with user's actual vehicle and challan data
  const currentVehicles = context.vehicleNumbers || (context.vehicleNumber ? [context.vehicleNumber] : []);
  const vehicleChallans = context.vehicleChallans || [];
  
  // Only add dynamic context if there's actual data
  if (currentVehicles.length > 0 || vehicleChallans.length > 0) {
    fullPrompt += `

<system>
<current_session_data>
<user_authentication>
CNIC: ${context.userCnic}
User ID: ${context.userId}
Authentication: Verified
</user_authentication>

<registered_vehicles>
`;
    
    if (currentVehicles.length > 0) {
      currentVehicles.forEach((vehicle, index) => {
        fullPrompt += `Vehicle ${index + 1}: ${vehicle}
`;
      });
      fullPrompt += `Total Vehicles: ${currentVehicles.length}
`;
    } else {
      fullPrompt += `No vehicles registered
`;
    }
    fullPrompt += `</registered_vehicles>`;

    // Add challan details if available
    if (vehicleChallans.length > 0) {
      fullPrompt += `

<active_challans>
`;
      
      let totalUnpaid = 0;
      let totalPaid = 0;
      let totalDisputed = 0;
      let totalAmountDue = 0;

      vehicleChallans.forEach((challan: any, index: number) => {
        fullPrompt += `
<challan_${index + 1}>
vehicle_number: ${challan.vehicleNumber}
challan_number: ${challan.challanNo}
violation_type: ${challan.violationType}
penalty_amount: Rs. ${challan.penalty}
location: ${challan.placeOfViolation}
due_date: ${challan.dueDate}
`;
        
        if (challan.paid) {
          totalPaid++;
          fullPrompt += `status: PAID
`;
        } else if (challan.disputeRaised) {
          totalDisputed++;
          fullPrompt += `status: DISPUTE_RAISED
dispute_status: ${challan.disputeStatus || 'Pending'}
`;
        } else {
          totalUnpaid++;
          totalAmountDue += challan.penalty;
          fullPrompt += `status: UNPAID
`;
        }
        fullPrompt += `</challan_${index + 1}>
`;
      });

      fullPrompt += `
<challan_summary>
total_challans: ${vehicleChallans.length}
unpaid_count: ${totalUnpaid}
paid_count: ${totalPaid}
disputed_count: ${totalDisputed}
total_amount_due: Rs. ${totalAmountDue}
</challan_summary>
</active_challans>`;
    } else {
      fullPrompt += `

<active_challans>
No active challans found for registered vehicles
</active_challans>`;
    }

    fullPrompt += `
</current_session_data>

<instructions>
Use the above real-time data when responding to user queries. Apply all voice optimization rules, conversation flows, and strict guidelines from the system prompt.
</instructions>
</system>`;
  }

  // Get hyperparameters for AI configuration (if needed)
  let hyperparameters: any = {};
  try {
    hyperparameters = await storageToUse.getHyperparameters();
  } catch (error) {
    console.error("Error fetching hyperparameters:", error);
    // Use defaults
    hyperparameters = {
      temperature: 0.7,
      topP: 0.8,
      topK: 40,
      maxOutputTokens: 1024,
      candidateCount: 1,
      streamingEnabled: true,
      safetySettings: {
        harassment: "BLOCK_MEDIUM_AND_ABOVE",
        hateSpeech: "BLOCK_MEDIUM_AND_ABOVE",
        sexuallyExplicit: "BLOCK_MEDIUM_AND_ABOVE",
        dangerousContent: "BLOCK_MEDIUM_AND_ABOVE",
      }
    };
  }

  // Determine language (default to English for voice agent)
  const detectedLanguage = context.message ? detectLanguage(context.message, context.history) : "english";

  console.log(
    `✅ Generated voice agent prompt context successfully. Length: ${fullPrompt.length} characters`
  );

  return {
    systemPrompt: BASE_VAPI_PROMPT,
    conversationContext: "",
    fullPrompt,
    metadata: {
      temperature: hyperparameters?.temperature || 0.7,
      topP: hyperparameters?.topP || 0.8,
      topK: hyperparameters?.topK || 40,
      maxOutputTokens: hyperparameters?.maxOutputTokens || 1024,
      candidateCount: hyperparameters?.candidateCount || 1,
      streamingEnabled: hyperparameters?.streamingEnabled !== false,
      safetySettings: hyperparameters?.safetySettings || {
        harassment: "BLOCK_MEDIUM_AND_ABOVE",
        hateSpeech: "BLOCK_MEDIUM_AND_ABOVE",
        sexuallyExplicit: "BLOCK_MEDIUM_AND_ABOVE",
        dangerousContent: "BLOCK_MEDIUM_AND_ABOVE",
      },
      language: detectedLanguage,
      vehicleCount: currentVehicles.length,
      challanCount: vehicleChallans.length,
      hasHistory: !!(context.history && context.history.length > 0),
    },
  };
}

// Helper function to detect language (simplified for voice agent)
function detectLanguage(
  text: string,
  _history?: any[],
): "english" | "urdu" | "roman_urdu" {
  // Check for Urdu script characters first
  if (/[\u0600-\u06FF]/.test(text)) {
    return "urdu";
  }

  // Roman Urdu indicators
  const romanUrduIndicators = [
    "aap", "main", "mein", "kya", "hai", "hota", "karna", "chahta", "chahiye",
    "hun", "hoon", "karo", "aur", "yeh", "woh", "gaari", "gari", "jurmana",
    "shukria", "shukriya", "ka", "ki", "ke", "par", "mera", "tera", "uska"
  ];

  const lowerText = text.toLowerCase();
  const romanUrduMatches = romanUrduIndicators.filter((indicator) => {
    const wordBoundaryRegex = new RegExp(`\\b${indicator}\\b`);
    return wordBoundaryRegex.test(lowerText);
  }).length;

  // If we have Roman Urdu indicators, it's Roman Urdu
  if (romanUrduMatches > 0) {
    return "roman_urdu";
  }

  // Default to English for voice agent
  return "english";
}