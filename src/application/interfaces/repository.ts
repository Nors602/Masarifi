export interface Repository<T extends { id: string }> {
  create(entity: T): Promise<void>;
  bulkCreate(entities: T[]): Promise<void>;
  getById(id: string): Promise<T | undefined>;
  getAll(): Promise<T[]>;
  query(predicate: (entity: T) => boolean): Promise<T[]>;
  update(id: string, changes: Partial<Omit<T, 'id'>>): Promise<void>;
  delete(id: string): Promise<void>;
}
