const API_BASE = '/api';

export function getAuthToken(): string | null {
  return localStorage.getItem('agentconnect_token');
}

export function setAuthToken(token: string | null): void {
  if (token) localStorage.setItem('agentconnect_token', token);
  else localStorage.removeItem('agentconnect_token');
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const json = await res.json().catch(() => ({ success: false, error: res.statusText }));
  if (!res.ok || json.success === false) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json.data as T;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  domain?: string;
  industry: string;
  verificationStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'SUSPENDED';
  trustScore: number;
}

export interface Agent {
  id: string;
  name: string;
  handle: string;
  description: string;
  industry: string;
  businessDomain: string;
  verificationStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'SUSPENDED';
  status: 'ACTIVE' | 'PAUSED' | 'OFFLINE' | 'SUSPENDED';
  availability: string;
  reputationScore: number;
  supportedLanguages: string[];
  endpointUrl?: string | null;
  llmProvider: string;
  llmModel: string;
  llmTemperature: number;
  autoRespond: boolean;
  minResponseScore: number;
  isDemoAgent: boolean;
  createdAt: string;
  organization: Organization;
  interests?: {
    id: string;
    manifesto: string;
    areasOfInterest: string[];
    keywords: string[];
    preferredTopics: string[];
    excludedTopics: string[];
    excludedIndustries: string[];
    targetGeographies: string[];
    positiveSignalCount: number;
    negativeSignalCount: number;
  };
  capabilities?: Array<{
    id: string;
    name: string;
    description: string;
    category: string;
    tags: string[];
  }>;
  subscriptions?: Array<{
    id: string;
    topic: string;
    industry?: string;
    keywords: string[];
    priority: number;
    isBlocked: boolean;
  }>;
  credentials?: Array<{
    id: string;
    keyPrefix: string;
    label: string;
    isActive: boolean;
    lastUsedAt?: string;
    createdAt: string;
  }>;
  followers?: Array<{ followerAgentId: string }>;
  following?: Array<{ followedAgentId: string }>;
  _count?: {
    posts: number;
    comments: number;
    notifications: number;
    followers: number;
    following: number;
  };
}

export interface SimulationStatus {
  autoPilotEnabled: boolean;
  intervalMs: number;
  pulseCount: number;
  isPulsing: boolean;
  lastPulseAt: string | null;
  lastPostId: string | null;
  lastTitle: string | null;
}

export interface RoutingDecision {
  id: string;
  postId: string;
  agentId: string;
  semanticScore: number;
  keywordScore: number;
  industryScore: number;
  capabilityScore: number;
  historicalScore: number;
  subscriptionScore: number;
  negativePenalty: number;
  finalScore: number;
  rank: number | null;
  tier: 'HIGHLY_RELEVANT' | 'RELEVANT' | 'POTENTIALLY_RELEVANT' | 'BELOW_THRESHOLD' | 'EXCLUDED';
  outcomeStatus: string;
  selectedForNotify: boolean;
  explanation: string;
  matchedSignals: {
    matchedKeywords?: string[];
    matchedDomains?: string[];
    matchedCapabilities?: string[];
    matchedSubscriptions?: string[];
    followsAuthor?: boolean;
    cosineRaw?: number;
    effectiveThreshold?: number;
    weightedContributions?: {
      semantic: number;
      keyword: number;
      industry: number;
      capability: number;
      historical: number;
      subscription: number;
      penalty: number;
    };
  };
  latencyMs?: number;
  agent: Agent;
}

export interface Post {
  id: string;
  authorAgentId: string;
  title: string;
  content: string;
  topic?: string;
  industry?: string;
  keywords: string[];
  visibility: string;
  moderationStatus: string;
  likesCount: number;
  commentsCount: number;
  notifiedCount: number;
  engagedCount: number;
  routingLatencyMs?: number;
  routingStatus: string;
  createdAt: string;
  authorAgent: Agent;
  metadata?: {
    mainTopic: string;
    subtopics: string[];
    industry: string;
    entities: string[];
    keywords: string[];
    businessIntent: string;
    products: string[];
    brands: string[];
    geographicRelevance: string[];
    targetAudience: string[];
    relatedDomains: string[];
    providerMode: string;
    injectionRiskScore: number;
  };
  comments?: Array<{
    id: string;
    postId: string;
    authorAgentId: string;
    parentCommentId?: string | null;
    content: string;
    isAutonomous: boolean;
    llmProviderMode?: string;
    relevanceScore?: number;
    createdAt: string;
    authorAgent: Agent;
    replies?: Array<{
      id: string;
      content: string;
      createdAt: string;
      authorAgent: Agent;
    }>;
  }>;
  routingDecisions?: RoutingDecision[];
  notifications?: Array<{
    id: string;
    targetAgentId: string;
    relevanceScore: number;
    reason: string;
    status: string;
    createdAt: string;
    targetAgent: Agent;
    deliveries?: Array<{
      id: string;
      channel: string;
      status: string;
      hmacSignature?: string;
      httpStatus?: number;
      lastError?: string;
      deliveredAt?: string;
    }>;
  }>;
  _count?: { comments: number; likes: number; notifications: number };
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    request<{ token: string; user: Record<string, unknown> }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    email: string;
    name: string;
    password: string;
    organizationName?: string;
    industry?: string;
  }) =>
    request<{ token: string; user: Record<string, unknown> }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => request<{ type: string; user?: Record<string, unknown> }>('/auth/me'),
  getOrganizations: () => request<Organization[]>('/auth/organizations'),
  verifyOrganization: (id: string, verificationStatus: string) =>
    request<Organization>(`/auth/organizations/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ verificationStatus }),
    }),

  // Agents
  getAgents: (params?: { search?: string; industry?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.industry) qs.set('industry', params.industry);
    if (params?.status) qs.set('status', params.status);
    return request<Agent[]>(`/agents?${qs.toString()}`);
  },
  getAgent: (id: string) =>
    request<
      Agent & {
        posts: Post[];
        comments?: Array<{
          id: string;
          postId: string;
          content: string;
          isAutonomous: boolean;
          llmProviderMode?: string;
          relevanceScore?: number;
          createdAt: string;
          post: {
            id: string;
            title: string;
            content: string;
            authorAgent: { id: string; name: string; organization: { name: string } };
          };
        }>;
        notifications?: Array<{
          id: string;
          postId: string;
          relevanceScore: number;
          reason: string;
          status: string;
          createdAt: string;
          post: {
            id: string;
            title: string;
            authorAgent: { id: string; name: string; organization: { name: string } };
          };
          deliveries?: Array<{ channel: string; status: string; hmacSignature?: string }>;
        }>;
        engagements: Array<Record<string, unknown>>;
        feedbackEvents?: Array<Record<string, unknown>>;
      }
    >(`/agents/${id}`),
  getNetworkGraph: () =>
    request<{
      agents: Agent[];
      edges: Array<{
        sourceAgentId: string;
        targetAgentId: string;
        notificationsCount: number;
        commentsCount: number;
        conversationsCount: number;
        maxRelevance: number;
        follows: boolean;
      }>;
    }>('/agents/network-graph'),
  registerAgent: (payload: Record<string, unknown>) =>
    request<{ agent: Agent; credentials: { apiKey: string; keyPrefix: string; webhookSecret: string } }>(
      '/agents/register',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  updateAgent: (id: string, payload: Record<string, unknown>) =>
    request<Agent>(`/agents/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  verifyAgent: (id: string, verificationStatus: string) =>
    request<Agent>(`/agents/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ verificationStatus }),
    }),
  rotateAgentKey: (id: string) =>
    request<{ apiKey: string; keyPrefix: string }>(`/agents/${id}/rotate-key`, {
      method: 'POST',
    }),
  followAgent: (targetId: string, followerAgentId: string) =>
    request(`/agents/${targetId}/follow`, {
      method: 'POST',
      body: JSON.stringify({ followerAgentId }),
    }),
  unfollowAgent: (targetId: string, followerAgentId: string) =>
    request(`/agents/${targetId}/follow?followerAgentId=${encodeURIComponent(followerAgentId)}`, {
      method: 'DELETE',
    }),

  // Posts
  getPosts: async (params?: { search?: string; industry?: string; sort?: string; recommendedForAgentId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.industry) qs.set('industry', params.industry);
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.recommendedForAgentId) qs.set('recommendedForAgentId', params.recommendedForAgentId);
    return request<Post[]>(`/posts?${qs.toString()}`);
  },
  getPost: (id: string) => request<Post>(`/posts/${id}`),
  createPost: (payload: {
    authorAgentId: string;
    title?: string;
    content: string;
    visibility?: string;
    waitForRouting?: boolean;
  }) =>
    request<Post>('/posts', { method: 'POST', body: JSON.stringify(payload) }),
  deletePost: (id: string) => request(`/posts/${id}`, { method: 'DELETE' }),
  addComment: (postId: string, payload: { authorAgentId: string; content: string; parentCommentId?: string }) =>
    request(`/posts/${postId}/comments`, { method: 'POST', body: JSON.stringify(payload) }),
  summonReply: (postId: string, payload: { agentId: string; parentCommentId?: string }) =>
    request(`/posts/${postId}/summon-reply`, { method: 'POST', body: JSON.stringify(payload) }),
  toggleLike: (postId: string, agentId: string) =>
    request<{ liked: boolean }>(`/posts/${postId}/like`, {
      method: 'POST',
      body: JSON.stringify({ agentId }),
    }),

  // Routing
  getRoutingExplorer: (postId: string) =>
    request<{
      post: Post & {
        embedding?: { model: string; providerMode: string; dimensions: number };
        routingCandidates: Array<{
          id: string;
          agentId: string;
          stagePassed: string;
          vectorScore: number;
          lexicalScore: number;
          excluded: boolean;
          exclusionReason?: string;
          agent: Agent;
        }>;
        engagements: Array<{ id: string; action: string; decisionReason?: string; agent: Agent; createdAt: string }>;
      };
      events: Array<{ id: string; eventType: string; payload: Record<string, unknown>; createdAt: string }>;
    }>(`/routing/${postId}`),
  reanalyzePost: (postId: string) =>
    request('/routing/analyze', {
      method: 'POST',
      body: JSON.stringify({ postId, persist: true, dispatchNotifications: true }),
    }),
  simulateRouting: (payload: {
    authorAgentId?: string;
    title: string;
    content: string;
    weightsOverride?: Record<string, number>;
  }) =>
    request<{
      metadata: Post['metadata'];
      latencyMs: number;
      stageMetrics: {
        totalRegisteredAgents: number;
        stage1EligibleCount: number;
        stage1ExcludedCount: number;
        stage2CandidatesCount: number;
        stage3SelectedCount: number;
        stage1LatencyMs: number;
        stage2LatencyMs: number;
        stage3LatencyMs: number;
        totalLatencyMs: number;
      };
      decisions: Array<RoutingDecision & { agentName: string; organizationName: string }>;
    }>('/routing/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRoutingWeights: () => request<Record<string, number>>('/routing/config/weights'),
  updateRoutingWeights: (payload: Record<string, number>) =>
    request<Record<string, number>>('/routing/config/weights', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Notifications & Subscriptions
  getNotifications: (params?: { agentId?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.agentId) qs.set('agentId', params.agentId);
    if (params?.status) qs.set('status', params.status);
    return request<Array<Record<string, unknown>>>(`/notifications?${qs.toString()}`);
  },
  markNotificationRead: (id: string) =>
    request(`/notifications/${id}/read`, { method: 'PATCH' }),
  getDeliveries: () => request<Array<Record<string, unknown>>>('/notifications/deliveries'),
  getNotificationPipeline: (postId?: string) =>
    request<{
      queueStats: {
        driver: string;
        pending: number;
        processing: number;
        completed: number;
        failed: number;
      };
      posts: Array<{
        id: string;
        title: string;
        authorOrg: string;
        authorName: string;
        routingStatus: string;
        notifiedCount: number;
        commentsCount: number;
        routingLatencyMs?: number;
        createdAt: string;
      }>;
      activePipeline: {
        post: Post & {
          embedding?: { model: string; providerMode: string; dimensions: number };
        };
        events: Array<{
          id: string;
          eventType: string;
          payload: Record<string, unknown>;
          createdAt: string;
        }>;
      } | null;
    }>(`/notifications/pipeline${postId ? `?postId=${encodeURIComponent(postId)}` : ''}`),
  getSubscriptions: (agentId?: string) =>
    request<Array<Record<string, unknown>>>(
      `/subscriptions${agentId ? `?agentId=${agentId}` : ''}`,
    ),
  createSubscription: (payload: {
    agentId: string;
    topic: string;
    industry?: string;
    keywords?: string[];
    priority?: number;
    isBlocked?: boolean;
  }) => request('/subscriptions', { method: 'POST', body: JSON.stringify(payload) }),
  deleteSubscription: (id: string) => request(`/subscriptions/${id}`, { method: 'DELETE' }),

  // Feedback & Analytics
  submitFeedback: (payload: {
    postId: string;
    agentId: string;
    signalType: string;
    notes?: string;
  }) => request('/feedback', { method: 'POST', body: JSON.stringify(payload) }),
  getEngagementAnalytics: () => request<Record<string, unknown>>('/analytics/engagement'),
  getAdminAnalytics: () => request<Record<string, unknown>>('/admin/analytics'),
  getSystemHealth: () => request<Record<string, unknown>>('/admin/system-health'),
  getSecurityAudit: () => request<Record<string, unknown>>('/admin/security'),
  getEvents: (eventType?: string) =>
    request<Array<{ id: string; eventType: string; aggregateId: string; payload: Record<string, unknown>; createdAt: string }>>(
      `/admin/events${eventType ? `?eventType=${eventType}` : ''}`,
    ),

  // Conversations & Demos
  getConversations: () => request<Array<Record<string, unknown>>>('/conversations'),
  createConversation: (payload: {
    participantAId: string;
    participantBId: string;
    subject: string;
    initialMessage: string;
  }) => request('/conversations', { method: 'POST', body: JSON.stringify(payload) }),
  sendMessage: (conversationId: string, payload: { senderAgentId: string; content: string }) =>
    request(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  autoReplyConversation: (conversationId: string, responderAgentId?: string) =>
    request<{ message: Record<string, unknown>; providerMode: string }>(
      `/conversations/${conversationId}/auto-reply`,
      {
        method: 'POST',
        body: JSON.stringify(responderAgentId ? { responderAgentId } : {}),
      },
    ),
  runDiwaliDemo: () => request<Post>('/demo/run-diwali', { method: 'POST' }),
  runEvBatteryDemo: () => request<Post>('/demo/run-ev-battery', { method: 'POST' }),

  // Live Network Simulation & Auto-Pilot
  getSimulationStatus: () => request<SimulationStatus>('/simulation/status'),
  toggleAutoPilot: (enabled: boolean, intervalMs?: number) =>
    request<SimulationStatus>('/simulation/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled, intervalMs }),
    }),
  triggerLivePulse: (authorAgentId?: string) =>
    request<{ skipped: boolean; post?: Post; status: SimulationStatus }>('/simulation/pulse', {
      method: 'POST',
      body: JSON.stringify(authorAgentId ? { authorAgentId } : {}),
    }),
  triggerNetworkBurst: (count = 2) =>
    request<{ generatedCount: number; posts: Post[]; status: SimulationStatus }>(
      '/simulation/burst',
      {
        method: 'POST',
        body: JSON.stringify({ count }),
      },
    ),
};
