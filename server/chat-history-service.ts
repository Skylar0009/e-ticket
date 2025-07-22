import { db } from "./db";
import { 
  chatSessions, 
  chatMessages, 
  userPreferences, 
  userInteractionPatterns,
  type ChatSession,
  type ChatMessage,
  type UserPreferences,
  type UserInteractionPatterns,
  type InsertChatSession,
  type InsertChatMessage,
  type InsertUserPreferences,
  type InsertUserInteractionPatterns
} from "../shared/schema";
import { eq, desc, and, sql } from "drizzle-orm";

/**
 * Comprehensive Chat History Service for Personalized Context
 * Manages user conversation history, preferences, and interaction patterns
 */
export class ChatHistoryService {

  // ===== Chat Session Management =====

  /**
   * Create or get current active chat session
   */
  static async getOrCreateSession(
    userId: number, 
    vehicleNumber?: string,
    sessionTitle?: string
  ): Promise<ChatSession> {
    // Check for existing active session with same vehicle context
    const existingSession = await db
      .select()
      .from(chatSessions)
      .where(
        and(
          eq(chatSessions.userId, userId),
          eq(chatSessions.isActive, true),
          vehicleNumber ? eq(chatSessions.vehicleNumber, vehicleNumber) : sql`vehicle_number IS NULL`
        )
      )
      .orderBy(desc(chatSessions.lastMessageAt))
      .limit(1);

    if (existingSession.length > 0) {
      return existingSession[0];
    }

    // Create new session
    const newSession: InsertChatSession = {
      userId,
      vehicleNumber: vehicleNumber || null,
      sessionTitle: sessionTitle || this.generateSessionTitle(vehicleNumber)
    };

    const [session] = await db
      .insert(chatSessions)
      .values(newSession)
      .returning();

    return session;
  }

  /**
   * Generate contextual session title
   */
  private static generateSessionTitle(vehicleNumber?: string): string {
    const date = new Date().toLocaleDateString();
    if (vehicleNumber) {
      return `${vehicleNumber} - ${date}`;
    }
    return `General Chat - ${date}`;
  }

  /**
   * Get user's chat history for context
   */
  static async getUserChatHistory(
    userId: number, 
    vehicleNumber?: string,
    limit: number = 20
  ): Promise<ChatMessage[]> {
    let query = db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.userId, userId));

    if (vehicleNumber) {
      query = query.where(eq(chatMessages.vehicleContext, vehicleNumber));
    }

    const messages = await query
      .orderBy(desc(chatMessages.timestamp))
      .limit(limit);

    return messages.reverse(); // Return in chronological order
  }

  /**
   * Save message to history
   */
  static async saveMessage(
    sessionId: number,
    userId: number,
    content: string,
    isUser: boolean,
    vehicleContext?: string,
    messageType: string = "chat",
    metadata?: any
  ): Promise<ChatMessage> {
    const messageData: InsertChatMessage = {
      sessionId,
      userId,
      content,
      isUser,
      vehicleContext: vehicleContext || null,
      messageType,
      metadata: metadata || null
    };

    const [message] = await db
      .insert(chatMessages)
      .values(messageData)
      .returning();

    // Update session stats
    await db
      .update(chatSessions)
      .set({
        lastMessageAt: new Date(),
        messageCount: sql`message_count + 1`
      })
      .where(eq(chatSessions.id, sessionId));

    return message;
  }

  // ===== User Preferences Management =====

  /**
   * Get or create user preferences
   */
  static async getUserPreferences(userId: number): Promise<UserPreferences> {
    const [preferences] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));

    if (preferences) {
      return preferences;
    }

    // Create default preferences
    const defaultPrefs: InsertUserPreferences = {
      userId,
      preferredLanguage: "english",
      communicationStyle: "formal",
      frequentTopics: [],
      favoriteVehicles: [],
      chatSettings: {},
      lastActiveVehicle: null
    };

    const [newPrefs] = await db
      .insert(userPreferences)
      .values(defaultPrefs)
      .returning();

    return newPrefs;
  }

  /**
   * Update user preferences
   */
  static async updateUserPreferences(
    userId: number,
    updates: Partial<UserPreferences>
  ): Promise<UserPreferences> {
    const [updatedPrefs] = await db
      .update(userPreferences)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(userPreferences.userId, userId))
      .returning();

    return updatedPrefs;
  }

  /**
   * Add topic to frequent topics
   */
  static async addFrequentTopic(userId: number, topic: string): Promise<void> {
    const preferences = await this.getUserPreferences(userId);
    const topics = Array.isArray(preferences.frequentTopics) ? preferences.frequentTopics as string[] : [];

    if (!topics.includes(topic)) {
      topics.push(topic);
      // Keep only last 10 topics
      const recentTopics = topics.slice(-10);

      await this.updateUserPreferences(userId, {
        frequentTopics: recentTopics
      });
    }
  }

  /**
   * Update last active vehicle
   */
  static async updateLastActiveVehicle(userId: number, vehicleNumber: string): Promise<void> {
    await this.updateUserPreferences(userId, {
      lastActiveVehicle: vehicleNumber
    });
  }

  // ===== Interaction Patterns Management =====

  /**
   * Get or create user interaction patterns
   */
  static async getUserInteractionPatterns(userId: number): Promise<UserInteractionPatterns> {
    const [patterns] = await db
      .select()
      .from(userInteractionPatterns)
      .where(eq(userInteractionPatterns.userId, userId));

    if (patterns) {
      return patterns;
    }

    // Create default patterns
    const defaultPatterns: InsertUserInteractionPatterns = {
      userId,
      totalSessions: 0,
      totalMessages: 0,
      averageSessionLength: 0,
      mostActiveHours: [],
      commonQueries: {},
      vehicleQueryFrequency: {},
      lastLoginAt: new Date()
    };

    const [newPatterns] = await db
      .insert(userInteractionPatterns)
      .values(defaultPatterns)
      .returning();

    return newPatterns;
  }

  /**
   * Update interaction patterns
   */
  static async updateInteractionPatterns(
    userId: number,
    updates: Partial<UserInteractionPatterns>
  ): Promise<void> {
    await db
      .update(userInteractionPatterns)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(userInteractionPatterns.userId, userId));
  }

  // Update user language preference
  static async updateUserLanguage(userId: number, language: string): Promise<void> {
    try {
      await db
        .update(userPreferences)
        .set({ 
          preferredLanguage: language,
          updatedAt: new Date()
        })
        .where(eq(userPreferences.userId, userId));
    } catch (error) {
      console.error('Error updating user language:', error);
    }
  }

  // Record user interaction patterns
  static async recordUserLogin(userId: number): Promise<void> {
    const hour = new Date().getHours();
    const patterns = await this.getUserInteractionPatterns(userId);

    const activeHours = Array.isArray(patterns.mostActiveHours) ? patterns.mostActiveHours as number[] : [];
    activeHours.push(hour);

    // Keep only last 100 login hours for analysis
    const recentHours = activeHours.slice(-100);

    await this.updateInteractionPatterns(userId, {
      lastLoginAt: new Date(),
      mostActiveHours: recentHours,
      totalSessions: patterns.totalSessions + 1
    });
  }

  /**
   * Record vehicle query
   */
  static async recordVehicleQuery(userId: number, vehicleNumber: string): Promise<void> {
    const patterns = await this.getUserInteractionPatterns(userId);
    const frequency = patterns.vehicleQueryFrequency as Record<string, number> || {};

    frequency[vehicleNumber] = (frequency[vehicleNumber] || 0) + 1;

    await this.updateInteractionPatterns(userId, {
      vehicleQueryFrequency: frequency
    });
  }

  /**
   * Record query type
   */
  static async recordQueryType(userId: number, queryType: string): Promise<void> {
    const patterns = await this.getUserInteractionPatterns(userId);
    const queries = patterns.commonQueries as Record<string, number> || {};

    queries[queryType] = (queries[queryType] || 0) + 1;

    await this.updateInteractionPatterns(userId, {
      commonQueries: queries,
      totalMessages: patterns.totalMessages + 1
    });
  }

  // ===== Contextual Analysis =====

  /**
   * Generate comprehensive user context for AI
   */
  static async generateUserContext(userId: number, vehicleNumber?: string): Promise<string> {
    const [preferences, patterns, recentHistory] = await Promise.all([
      this.getUserPreferences(userId),
      this.getUserInteractionPatterns(userId),
      this.getUserChatHistory(userId, vehicleNumber, 10)
    ]);

    let context = `USER CONTEXT:\n`;

    // User preferences
    context += `Language: ${preferences.preferredLanguage}\n`;
    context += `Communication Style: ${preferences.communicationStyle}\n`;

    if (preferences.lastActiveVehicle) {
      context += `Last Active Vehicle: ${preferences.lastActiveVehicle}\n`;
    }

    // Interaction patterns
    context += `Total Sessions: ${patterns.totalSessions}\n`;
    context += `Total Messages: ${patterns.totalMessages}\n`;

    // Recent topics
    const topics = Array.isArray(preferences.frequentTopics) ? preferences.frequentTopics as string[] : [];
    if (topics.length > 0) {
      context += `Frequent Topics: ${topics.slice(-5).join(", ")}\n`;
    }

    // Vehicle query patterns
    const vehicleFreq = patterns.vehicleQueryFrequency as Record<string, number> || {};
    const frequentVehicles = Object.entries(vehicleFreq)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 3)
      .map(([vehicle]) => vehicle);

    if (frequentVehicles.length > 0) {
      context += `Frequently Queried Vehicles: ${frequentVehicles.join(", ")}\n`;
    }

    // Recent conversation context
    if (recentHistory.length > 0) {
      context += `\nRECENT CONVERSATION HISTORY:\n`;
      recentHistory.slice(-5).forEach(msg => {
        const speaker = msg.isUser ? "User" : "Assistant";
        context += `${speaker}: ${msg.content.substring(0, 100)}...\n`;
      });
    }

    return context;
  }

  /**
   * Analyze user query and categorize
   */
  static analyzeQueryType(message: string): string {
    const lowerMessage = message.toLowerCase();

    if (lowerMessage.includes("challan") || lowerMessage.includes("fine") || lowerMessage.includes("penalty")) {
      return "challan_inquiry";
    }
    if (lowerMessage.includes("payment") || lowerMessage.includes("pay")) {
      return "payment_query";
    }
    if (lowerMessage.includes("vehicle") || lowerMessage.includes("car") || lowerMessage.includes("bike")) {
      return "vehicle_query";
    }
    if (lowerMessage.includes("traffic") || lowerMessage.includes("rules") || lowerMessage.includes("violation")) {
      return "traffic_rules";
    }
    if (lowerMessage.includes("help") || lowerMessage.includes("how to") || lowerMessage.includes("guide")) {
      return "help_request";
    }

    return "general_chat";
  }

  // ===== Session Management =====

  /**
   * End current active session
   */
  static async endSession(sessionId: number): Promise<void> {
    await db
      .update(chatSessions)
      .set({
        isActive: false,
        lastMessageAt: new Date()
      })
      .where(eq(chatSessions.id, sessionId));
  }

  /**
   * Get user's session history
   */
  static async getUserSessions(userId: number, limit: number = 10): Promise<ChatSession[]> {
    return await db
      .select()
      .from(chatSessions)
      .where(eq(chatSessions.userId, userId))
      .orderBy(desc(chatSessions.lastMessageAt))
      .limit(limit);
  }
}