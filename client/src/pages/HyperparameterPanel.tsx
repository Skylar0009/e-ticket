import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/components/AuthContext";

interface GeminiHyperparameters {
  temperature: number;
  topP: number;
  topK: number;
  maxOutputTokens: number;
  candidateCount: number;
  stopSequences: string[];
  safetySettings: {
    harassment: string;
    hateSpeech: string;
    sexuallyExplicit: string;
    dangerousContent: string;
  };
  responseFormat: string;
  streamingEnabled: boolean;
}

const defaultHyperparameters: GeminiHyperparameters = {
  temperature: 0.7,
  topP: 0.8,
  topK: 40,
  maxOutputTokens: 1500,
  candidateCount: 1,
  stopSequences: [],
  safetySettings: {
    harassment: "BLOCK_MEDIUM_AND_ABOVE",
    hateSpeech: "BLOCK_MEDIUM_AND_ABOVE",
    sexuallyExplicit: "BLOCK_MEDIUM_AND_ABOVE",
    dangerousContent: "BLOCK_MEDIUM_AND_ABOVE",
  },
  responseFormat: "text",
  streamingEnabled: true,
};

export default function HyperparameterPanel() {
  const { user } = useAuth();
  const [hyperparameters, setHyperparameters] = useState<GeminiHyperparameters>(
    defaultHyperparameters,
  );
  const [loading, setLoading] = useState(false);
  const [newStopSequence, setNewStopSequence] = useState("");

  useEffect(() => {
    fetchHyperparameters();
  }, []);

  const fetchHyperparameters = async () => {
    try {
      const response = await fetch("/api/admin/hyperparameters", {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setHyperparameters(data.hyperparameters || defaultHyperparameters);
        
        // Show note if provided by the API
        if (data.note) {
          console.log("API Note:", data.note);
        }
      }
    } catch (error) {
      console.error("Error fetching hyperparameters:", error);
    }
  };

  const saveHyperparameters = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/hyperparameters", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({ hyperparameters }),
      });

      if (response.ok) {
        const data = await response.json();
        toast({
          title: "Acknowledged",
          description: data.message || "Hyperparameters update acknowledged",
        });
        
        // Show additional note if provided
        if (data.note) {
          toast({
            title: "Note",
            description: data.note,
            variant: "default",
          });
        }
      } else {
        throw new Error("Failed to save hyperparameters");
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to save hyperparameters",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const resetToDefaults = () => {
    setHyperparameters(defaultHyperparameters);
  };

  const addStopSequence = () => {
    if (
      newStopSequence.trim() &&
      !hyperparameters.stopSequences.includes(newStopSequence.trim())
    ) {
      setHyperparameters((prev) => ({
        ...prev,
        stopSequences: [...prev.stopSequences, newStopSequence.trim()],
      }));
      setNewStopSequence("");
    }
  };

  const removeStopSequence = (index: number) => {
    setHyperparameters((prev) => ({
      ...prev,
      stopSequences: prev.stopSequences.filter((_, i) => i !== index),
    }));
  };

  const updateSafetySetting = (
    key: keyof typeof hyperparameters.safetySettings,
    value: string,
  ) => {
    setHyperparameters((prev) => ({
      ...prev,
      safetySettings: {
        ...prev.safetySettings,
        [key]: value,
      },
    }));
  };

  if (!user || user.role !== "admin") {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="w-96">
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">
              Access denied. Admin privileges required.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Gemini Model Hyperparameters</h1>
          <p className="text-muted-foreground">
            Configure AI model behavior and response generation
          </p>
        </div>
        <div className="space-x-2">
          <Button variant="outline" onClick={resetToDefaults}>
            Reset to Defaults
          </Button>
          <Button onClick={saveHyperparameters} disabled={loading}>
            {loading ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>

      {/* Hardcoded Notice */}
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
        <div className="flex items-center space-x-2">
          <div className="text-yellow-800">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
          </div>
          <div>
            <h3 className="text-sm font-medium text-yellow-800">Hyperparameters are Hardcoded</h3>
            <p className="text-sm text-yellow-700 mt-1">
              For consistency and reliability, hyperparameters are now hardcoded and cannot be modified. 
              Changes made in this panel are logged but not applied to the system.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Generation Parameters */}
        <Card>
          <CardHeader>
            <CardTitle>Generation Parameters</CardTitle>
            <CardDescription>
              Control randomness and creativity of responses
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="temperature">
                Temperature: {hyperparameters.temperature}
              </Label>
              <Slider
                id="temperature"
                min={0}
                max={2}
                step={0.1}
                value={[hyperparameters.temperature]}
                onValueChange={(value) =>
                  setHyperparameters((prev) => ({
                    ...prev,
                    temperature: value[0],
                  }))
                }
                className="w-full"
              />
              <p className="text-sm text-muted-foreground">
                Higher values (0.8-1.0) make responses more natural, varied and human-like.
                Medium values (0.6-0.8) balance consistency with personality.
                Lower values (0.2-0.5) make responses more predictable but less engaging.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="topP">Top P: {hyperparameters.topP}</Label>
              <Slider
                id="topP"
                min={0}
                max={1}
                step={0.05}
                value={[hyperparameters.topP]}
                onValueChange={(value) =>
                  setHyperparameters((prev) => ({ ...prev, topP: value[0] }))
                }
                className="w-full"
              />
              <p className="text-sm text-muted-foreground">
                Nucleus sampling - consider tokens with cumulative probability
                up to this value
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="topK">Top K</Label>
              <Input
                id="topK"
                type="number"
                value={hyperparameters.topK}
                onChange={(e) =>
                  setHyperparameters((prev) => ({
                    ...prev,
                    topK: parseInt(e.target.value) || 0,
                  }))
                }
                min={1}
                max={100}
              />
              <p className="text-sm text-muted-foreground">
                Consider only the top K most likely tokens at each step
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="maxTokens">Max Output Tokens</Label>
              <Input
                id="maxTokens"
                type="number"
                value={hyperparameters.maxOutputTokens}
                onChange={(e) =>
                  setHyperparameters((prev) => ({
                    ...prev,
                    maxOutputTokens: parseInt(e.target.value) || 0,
                  }))
                }
                min={1}
                max={4000}
              />
              <p className="text-sm text-muted-foreground">
                Maximum response length. Lower values (500-800) force concise, 
                to-the-point responses. Higher values (1200-2000) allow detailed 
                explanations. Recommended: 800 for short, precise responses.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Output Configuration */}
        <Card>
          <CardHeader>
            <CardTitle>Output Configuration</CardTitle>
            <CardDescription>
              Configure response format and behavior
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center space-x-2">
              <Switch
                id="streaming"
                checked={hyperparameters.streamingEnabled}
                onCheckedChange={(checked) =>
                  setHyperparameters((prev) => ({
                    ...prev,
                    streamingEnabled: checked,
                  }))
                }
              />
              <Label htmlFor="streaming">Enable Streaming</Label>
            </div>

            <div className="space-y-2">
              <Label htmlFor="candidateCount">Candidate Count</Label>
              <Input
                id="candidateCount"
                type="number"
                value={hyperparameters.candidateCount}
                onChange={(e) =>
                  setHyperparameters((prev) => ({
                    ...prev,
                    candidateCount: parseInt(e.target.value) || 1,
                  }))
                }
                min={1}
                max={4}
              />
              <p className="text-sm text-muted-foreground">
                Number of response candidates to generate (only first is
                returned)
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="responseFormat">Response Format</Label>
              <select
                id="responseFormat"
                value={hyperparameters.responseFormat}
                onChange={(e) =>
                  setHyperparameters((prev) => ({
                    ...prev,
                    responseFormat: e.target.value,
                  }))
                }
                className="w-full p-2 border rounded-md"
              >
                <option value="text">Text</option>
                <option value="json">JSON</option>
              </select>
            </div>

            <Separator />

            <div className="space-y-2">
              <Label>Stop Sequences</Label>
              <div className="flex space-x-2">
                <Input
                  placeholder="Add stop sequence..."
                  value={newStopSequence}
                  onChange={(e) => setNewStopSequence(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && addStopSequence()}
                />
                <Button onClick={addStopSequence} size="sm">
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {hyperparameters.stopSequences.map((sequence, index) => (
                  <span
                    key={index}
                    className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-sm flex items-center gap-1"
                  >
                    {sequence}
                    <button
                      onClick={() => removeStopSequence(index)}
                      className="text-red-500 hover:text-red-700"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Safety Settings */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Safety Settings</CardTitle>
            <CardDescription>
              Configure content filtering and safety thresholds
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {Object.entries(hyperparameters.safetySettings).map(
                ([key, value]) => (
                  <div key={key} className="space-y-2">
                    <Label htmlFor={key}>
                      {key.charAt(0).toUpperCase() +
                        key.slice(1).replace(/([A-Z])/g, " $1")}
                    </Label>
                    <select
                      id={key}
                      value={value}
                      onChange={(e) =>
                        updateSafetySetting(
                          key as keyof typeof hyperparameters.safetySettings,
                          e.target.value,
                        )
                      }
                      className="w-full p-2 border rounded-md"
                    >
                      <option value="BLOCK_NONE">Block None</option>
                      <option value="BLOCK_ONLY_HIGH">Block Only High</option>
                      <option value="BLOCK_MEDIUM_AND_ABOVE">
                        Block Medium and Above
                      </option>
                      <option value="BLOCK_LOW_AND_ABOVE">
                        Block Low and Above
                      </option>
                    </select>
                  </div>
                ),
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
