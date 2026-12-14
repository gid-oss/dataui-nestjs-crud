import { Entity, Column, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';

import { Company } from '../companies/company.entity';

@Entity('notes')
export class Note {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'revision_id', nullable: false })
  revisionId: number;

  // no `ownerCompanyId` property: the join column only exists in the table
  @ManyToOne((type) => Company, { nullable: true })
  ownerCompany?: Company;
}
