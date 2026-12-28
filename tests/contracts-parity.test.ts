import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { PRISMA_ENUM_REGISTRY } from '@/lib/contracts-bridge';

describe('paridad de enums entre Prisma DMMF y contratos compartidos', () => {
  it('declara exactamente los 16 enums de Prisma con los mismos valores y orden', () => {
    const prismaEnums = Prisma.dmmf.datamodel.enums;
    const contractEnumNames = Object.keys(PRISMA_ENUM_REGISTRY).sort();
    const prismaEnumNames = prismaEnums.map((e) => e.name).sort();

    expect(contractEnumNames).toHaveLength(16);
    expect(prismaEnumNames).toEqual(contractEnumNames);

    for (const prismaEnum of prismaEnums) {
      const expected =
        PRISMA_ENUM_REGISTRY[prismaEnum.name as keyof typeof PRISMA_ENUM_REGISTRY];
      const actualValues = prismaEnum.values.map((v) => v.name);
      expect(actualValues, `Valores distintos en enum ${prismaEnum.name}`).toEqual([
        ...expected,
      ]);
    }
  });
});
