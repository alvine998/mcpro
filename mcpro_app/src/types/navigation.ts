export type BuyerTabName =
  | 'BuyerHome'
  | 'BuyerGallery'
  | 'BuyerDocuments'
  | 'BuyerTickets'
  | 'BuyerProfile';

export type FieldTabName =
  | 'FieldUnits'
  | 'FieldCamera'
  | 'FieldSync'
  | 'FieldDailyReport'
  | 'FieldDefects';

export type DetailRoute =
  | { name: 'UnitDetail'; unitId: string }
  | { name: 'Notifications' }
  | { name: 'FieldUnitUpdate'; unitId: string };
