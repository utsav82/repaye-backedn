// Common types used across all services

export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  created_at: Date;
}

export interface Expense {
  id: string;
  owner_id: string;
  title: string;
  currency: string;
  total_amount: number;
  note?: string;
  created_at: Date;
}

export interface ExpenseShare {
  id: string;
  expense_id: string;
  participant_id: string;
  owed_to_user_id: string;
  amount: number;
  status: 'PENDING' | 'ACKED' | 'PAID';
  created_at: Date;
}

export interface Notification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  entity_type?: string;
  entity_id?: string;
  created_at: Date;
}

export interface Balance {
  user_a_id: string;
  user_b_id: string;
  balance: number;
  last_updated: Date;
}

// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Request types
export interface CreateExpenseRequest {
  title: string;
  currency: string;
  total_amount: number;
  note?: string;
  shares: Array<{
    participant_id: string;
    owed_to_user_id?: string;
    amount: number;
  }>;
}

export interface CreateUserRequest {
  name: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: Omit<User, 'password_hash'>;
  access_token: string;
  refresh_token: string;
}

// Service communication types
export interface ServiceRequest<T = any> {
  data: T;
  user_id?: string;
  correlation_id: string;
}

export interface ServiceResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}
