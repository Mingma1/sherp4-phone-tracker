export type DeviceType = 'iPhone' | 'Android' | 'AirPods' | 'Accessory';

export type AcquisitionType = 'Purchase' | 'Exchange' | 'Trade-in' | 'Gift';

export interface Phone {
  id: string;
  createdAt: number;
  /** Last correction/edit time. Used by Firestore rules to audit changes. */
  updatedAt?: number;
  deviceType: DeviceType;
  model: string;
  /** IMEI for phones; optional for AirPods/Accessories which use serialNumber instead. */
  imei?: string;
  serialNumber?: string;
  storageCapacity?: string;
  color?: string;
  batteryHealth?: number;
  
  // Buy / Acquisition Info
  buyPrice: number;
  buyDate: string;
  buyLocation?: string;
  sellerName?: string;
  sellerNumber?: string;
  acquisitionType: AcquisitionType;
  /** What was given in an exchange/trade-in (e.g. old phone model). */
  exchangeWith?: string;
  /** Value assigned to the item given in exchange. */
  exchangeValue?: number;

  // Loan from mother (for purchase)
  loanAmount?: number;
  loanDate?: string;
  loanFrom?: string;        // e.g. "Mother"
  loanPaid?: boolean;
  loanPaidDate?: string;

  // Commission owed to mother (after sale)
  commissionAmount?: number;
  commissionPaid?: boolean;
  commissionPaidDate?: string;
  
  // Sell Info
  sellPrice?: number;
  sellDate?: string;
  sellLocation?: string;
  buyerName?: string;
  buyerNumber?: string;
  
  physicalCondition?: string;
  status: 'In Stock' | 'Sold' | 'Personal Use' | 'On Sale';
  imageUrl?: string;
  reportUrl?: string;
  remarks?: string;
  diagnosticInfo?: Record<string, string>;
}

export interface Part {
  id: string;
  name: string;
  /** Display, Battery, Cable, Motherboard, Camera, etc. */
  category: string;
  /** New, Tested-Working, Untested, For-Scrap */
  condition: string;
  /** Phone this part was harvested from, if any. */
  sourcePhoneId?: string;
  /** Phone models this part is compatible with. */
  compatibleModels?: string[];
  buyPrice: number;
  buyDate: string;
  buyLocation?: string;
  sellerName?: string;
  status: 'In Stock' | 'Used' | 'Reserved' | 'Sold' | 'Scrapped';
  imageUrl?: string;
  remarks?: string;
  createdAt: number;
  updatedAt?: number;
}

export interface Expense {
  id: string;
  phoneId: string;
  category: 'Repair' | 'Misc';
  description: string;
  amount: number;
  date: string;
}

