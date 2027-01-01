/* eslint-disable @typescript-eslint/no-explicit-any */
import crypto from 'crypto';

import {
  type NewPhone,
  type OldPhone,
  type OtherInventory,
  type PhoneVariant,
  type Prisma,
} from '@prisma/client';
import type { Request, Response } from 'express';

import { prisma } from '../configs/database';
import { handleCRMEvent, CRMEvent } from '../services/crm/crmEventService';
import { InventoryType, PaymentMethod, SaleStatus } from '../utils/constants';
import { buildExportPayload } from '../utils/exportFile';

type InventoryModel = NewPhone | OldPhone | OtherInventory | PhoneVariant;

interface CardDetails {
  cardType: string;
  cardNumber: string;
  cardHolderName: string;
  cardBank: string;
  expiryDate: string;
  cvv: string;
}
function ensureCardFields(card?: CardDetails): string | null {
  if (!card) return 'Missing card details';
  const { cardType, cardNumber, cardHolderName, cardBank, expiryDate, cvv } = card;
  if (!cardType) return 'cardType is required';
  if (!cardNumber || !/^\d{12}$/.test(String(cardNumber))) return 'cardNumber must be 12 digits';
  if (!cardHolderName) return 'cardHolderName is required';
  if (!cardBank) return 'cardBank is required';
  if (!expiryDate || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(String(expiryDate)))
    return 'expiryDate must be MM/YY';
  if (!cvv || !/^\d{3}$/.test(String(cvv))) return 'cvv must be 3 digits';
  return null;
}

const applyNewPhoneDiscount = async (
  db: typeof prisma | Prisma.TransactionClient,
  {
    discountId,
    inventoryId,
    phoneVariantId,
    quantity,
    unitPrice,
  }: {
    discountId?: number;
    inventoryId: number;
    phoneVariantId?: number | null;
    quantity: number;
    unitPrice: number;
  },
): Promise<{ appliedDiscountId: number | null; totalPrice: number }> => {
  const totalPrice = unitPrice * quantity;
  if (!discountId) {
    return { appliedDiscountId: null, totalPrice };
  }

  const discount = await db.discount.findUnique({ where: { id: discountId } });
  if (discount && discount.applicableTo.includes(InventoryType.NEW_PHONE)) {
    let discountedTotal = totalPrice;
    if (discount.discountType === 'FLAT') {
      discountedTotal -= (discount.companyDiscount || 0) + (discount.shopDiscount || 0);
    } else if (discount.discountType === 'PERCENTAGE') {
      discountedTotal -= discountedTotal * (((discount.companyDiscount || 0) + (discount.shopDiscount || 0)) / 100);
    }
    return {
      appliedDiscountId: discount.id,
      totalPrice: discountedTotal < 0 ? 0 : discountedTotal,
    };
  }

  const discountRequest = await db.discountRequest.findFirst({
    where: { id: discountId, isActive: true },
    select: {
      id: true,
      inventoryType: true,
      inventoryId: true,
      phoneVariantId: true,
      requestedPrice: true,
      modifiedPrice: true,
      status: true,
    },
  });

  if (
    !discountRequest ||
    discountRequest.inventoryType !== InventoryType.NEW_PHONE ||
    discountRequest.inventoryId !== inventoryId ||
    !['APPROVED', 'MODIFIED'].includes(discountRequest.status) ||
    (discountRequest.phoneVariantId && discountRequest.phoneVariantId !== (phoneVariantId ?? null))
  ) {
    throw new Error('Invalid or inapplicable discount');
  }

  const effectiveUnitPrice =
    discountRequest.modifiedPrice != null ? Number(discountRequest.modifiedPrice) : Number(discountRequest.requestedPrice);

  return {
    appliedDiscountId: null,
    totalPrice: Math.max(effectiveUnitPrice * quantity, 0),
  };
};

export const createOldPhoneSale = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      customerId,
      inventoryType,
      inventoryId,
      quantity = 1,
      paymentMethod,
      upiId,
      cardDetails,
      unitSalePrice,
    } = req.body;

    const employeeId = req.user?.id;

    const user = await prisma.user.findUnique({ where: { id: employeeId ?? 0, isActive: true } });
    if (!user || !user.storeId) {
      res.status(400).json({ message: 'Invalid/inactive employee or no store assigned' });
      return;
    }

    // customer
    const customer = await prisma.customer.findUnique({ where: { id: Number(customerId) } });
    if (!customer) {
      res.status(404).json({ message: 'Customer not found, please register first' });
      return;
    }

    // type guard
    if (inventoryType !== InventoryType.OLD_PHONE) {
      res.status(400).json({ message: 'Only OLD_PHONE sales are supported by this endpoint' });
      return;
    }

    // old phone exists + active
    const oldPhone = await prisma.oldPhone.findUnique({
      where: { id: Number(inventoryId), isActive: true },
    });
    if (!oldPhone) {
      res.status(404).json({ message: 'Old phone not found or inactive' });
      return;
    }
    if (
      oldPhone.purchaseStatus !== 'APPROVED' ||
      !oldPhone.isPurchased ||
      !oldPhone.finalPurchasePrice ||
      Number(oldPhone.finalPurchasePrice) <= 0
    ) {
      res.status(400).json({ message: 'Only priced, approved old phones can be sold' });
      return;
    }

    // Quantity must be 1 for unique used devices
    if (Number(quantity) !== 1) {
      res.status(400).json({ message: 'OLD_PHONE quantity must be exactly 1 per item' });
      return;
    }

    // Payment validations
    if (!paymentMethod) {
      res.status(400).json({ message: 'paymentMethod is required' });
      return;
    }
    if (paymentMethod === PaymentMethod.UPI && !upiId) {
      res.status(400).json({ message: 'upiId is required for UPI payments' });
      return;
    }
    if (paymentMethod === PaymentMethod.CARD) {
      const err = ensureCardFields(cardDetails);
      if (err) {
        res.status(400).json({ message: err });
        return;
      }
    }

    // Pricing (we trust client sale price for used device; no discount arithmetic here)
    const unit = Number(unitSalePrice ?? 0);
    if (!(unit > 0)) {
      res.status(400).json({ message: 'unitSalePrice must be > 0' });
      return;
    }
    const totalPrice = unit * 1; // quantity forced to 1

    // Persist
    const sale = await prisma.sale.create({
      data: {
        customerId: Number(customerId),
        employeeId: Number(employeeId),
        storeId: Number(user.storeId),
        paymentMethod,
        cardDetails: paymentMethod === PaymentMethod.CARD ? cardDetails : undefined,
        upiId: paymentMethod === PaymentMethod.UPI ? upiId : undefined,
        totalPrice,
        discountId: null, // not applied for OLD_PHONE
        quantity: 1,
        inventoryType: InventoryType.OLD_PHONE,
        inventoryId: Number(inventoryId),
        phoneVariantId: null,
        status: SaleStatus.COMPLETED,
      },
      select: {
        id: true,
        customer: { select: { id: true, name: true, phoneNumber: true } },
        employee: { select: { id: true, name: true } },
        store: { select: { id: true, name: true } },
        paymentMethod: true,
        cardDetails: true,
        upiId: true,
        totalPrice: true,
        quantity: true,
        inventoryType: true,
        inventoryId: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // make that phone inActive
    await prisma.oldPhone.update({
      where: { id: Number(inventoryId) },
      data: { isActive: false },
    });

    await handleCRMEvent(CRMEvent.SALE_COMPLETED, {
      customerId: Number(customerId),
      userId: Number(employeeId),
    });

    await prisma.lead.updateMany({
      where: {
        customerId,
        status: { not: 'CLOSED' },
      },
      data: {
        status: 'CLOSED',
      },
    });

    await prisma.followUp.updateMany({
      where: {
        customerId,
        status: 'PENDING',
      },
      data: {
        status: 'COMPLETED',
      },
    });

    res.status(201).json({ message: 'Sale created successfully', sale });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const bulkAddOldPhoneSales = async (req: Request, res: Response): Promise<void> => {
  try {
    const { customerId, paymentMethod, upiId, cardDetails, items } = req.body as {
      customerId: number;
      paymentMethod: (typeof PaymentMethod)[keyof typeof PaymentMethod];
      upiId?: string;
      cardDetails?: any;
      items: { inventoryId: number; quantity?: number; unitSalePrice: number }[];
    };

    const employeeId = req.user?.id;

    // employee/store
    const user = await prisma.user.findUnique({ where: { id: employeeId ?? 0, isActive: true } });
    if (!user || !user.storeId) {
      res.status(400).json({ message: 'Invalid/inactive employee or no store assigned' });
      return;
    }

    // customer
    const customer = await prisma.customer.findUnique({ where: { id: Number(customerId) } });
    if (!customer) {
      res.status(404).json({ message: 'Customer not found, please register first' });
      return;
    }

    // payment validations
    if (!paymentMethod) {
      res.status(400).json({ message: 'paymentMethod is required' });
      return;
    }
    if (paymentMethod === PaymentMethod.UPI && !upiId) {
      res.status(400).json({ message: 'upiId is required for UPI payments' });
      return;
    }
    if (paymentMethod === PaymentMethod.CARD) {
      const err = ensureCardFields(cardDetails);
      if (err) {
        res.status(400).json({ message: err });
        return;
      }
    }

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ message: 'items[] is required' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const created: any[] = [];

      for (const raw of items) {
        const inventoryId = Number(raw.inventoryId);
        const qty = Number(raw.quantity ?? 1);

        if (qty !== 1) {
          throw new Error(`OLD_PHONE quantity must be exactly 1 (inventoryId=${inventoryId})`);
        }

        // validate phone exists
        const oldPhone = await tx.oldPhone.findUnique({
          where: { id: inventoryId, isActive: true },
        });
        if (!oldPhone) {
          throw new Error(`Old phone ${inventoryId} not found or inactive`);
        }
        if (
          oldPhone.purchaseStatus !== 'APPROVED' ||
          !oldPhone.isPurchased ||
          !oldPhone.finalPurchasePrice ||
          Number(oldPhone.finalPurchasePrice) <= 0
        ) {
          throw new Error(`Old phone ${inventoryId} is still pending pricing or purchase approval`);
        }

        const unitSalePrice = Number(raw.unitSalePrice ?? 0);
        if (!(unitSalePrice > 0)) {
          throw new Error(`unitSalePrice must be > 0 (inventoryId=${inventoryId})`);
        }
        const totalPrice = unitSalePrice * qty; // qty=1

        const sale = await tx.sale.create({
          data: {
            customerId: Number(customerId),
            employeeId: Number(employeeId),
            storeId: Number(user.storeId),
            paymentMethod,
            cardDetails: paymentMethod === PaymentMethod.CARD ? cardDetails : undefined,
            upiId: paymentMethod === PaymentMethod.UPI ? upiId : undefined,
            totalPrice,
            discountId: null,
            quantity: 1,
            inventoryType: InventoryType.OLD_PHONE,
            inventoryId,
            phoneVariantId: null,
            status: SaleStatus.COMPLETED,
          },
          select: {
            id: true,
            inventoryId: true,
            totalPrice: true,
            quantity: true,
            paymentMethod: true,
            createdAt: true,
          },
        });

        // make that phone inActive
        await tx.oldPhone.update({
          where: { id: inventoryId },
          data: { isActive: false },
        });

        created.push(sale);
      }

      return created;
    });

    await handleCRMEvent(CRMEvent.SALE_COMPLETED, {
      customerId: Number(customerId),
      userId: Number(employeeId),
    });

    res.status(201).json({
      message: 'Sales created successfully',
      sales: result,
    });
  } catch (error) {
    if (error instanceof Error && /pending pricing|not found|unitSalePrice/i.test(error.message)) {
      res.status(400).json({ message: error.message });
      return;
    }
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const updateSale = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { paymentMethod, cardDetails, upiId, discountId, quantity, status, phoneVariantId } =
      req.body;

    const sale = await prisma.sale.findUnique({
      where: { id: Number(id), isActive: true },
      include: { discount: true, phoneVariant: true },
    });

    if (!sale) {
      res.status(404).json({ message: 'Sale not found or inactive' });
      return;
    }

    let inventory: InventoryModel | null = null;
    let model: 'newPhone' | 'oldPhone' | 'otherInventory' | 'phoneVariant';

    if (
      sale.inventoryType === InventoryType.NEW_PHONE &&
      (phoneVariantId !== undefined || sale.phoneVariantId)
    ) {
      const variantId = Number(phoneVariantId !== undefined ? phoneVariantId : sale.phoneVariantId);
      inventory = await prisma.phoneVariant.findFirst({
        where: {
          id: variantId,
          newPhoneId: sale.inventoryId,
        },
        include: {
          newPhone: true,
        },
      });
      model = 'phoneVariant';
      if (!inventory || !inventory.newPhoneId) {
        res.status(404).json({
          message: 'Phone variant not found or not associated with the specified new phone',
        });
        return;
      }
    } else {
      switch (sale.inventoryType) {
        case InventoryType.NEW_PHONE:
          inventory = await prisma.newPhone.findUnique({
            where: { id: sale.inventoryId },
          });
          model = 'newPhone';
          break;
        case InventoryType.OLD_PHONE:
          inventory = await prisma.oldPhone.findUnique({
            where: { id: sale.inventoryId },
          });
          model = 'oldPhone';
          break;
        default:
          inventory = await prisma.otherInventory.findUnique({
            where: { id: sale.inventoryId, isActive: true },
          });
          model = 'otherInventory';
          break;
      }
      if (!inventory) {
        res.status(404).json({ message: `${sale.inventoryType} not found` });
        return;
      }
    }

    const quantityDiff = quantity !== undefined ? quantity - sale.quantity : 0;
    const availableStock =
      model === 'phoneVariant'
        ? (inventory as PhoneVariant).stock
        : model === 'newPhone'
          ? (inventory as NewPhone).totalStock
          : model === 'otherInventory'
            ? (inventory as OtherInventory).stock
            : null;

    if (
      quantityDiff > 0 &&
      sale.inventoryType !== InventoryType.OLD_PHONE &&
      availableStock !== null &&
      availableStock < quantityDiff
    ) {
      res.status(400).json({ message: 'Insufficient stock for updated quantity' });
      return;
    }

    let discount = sale.discount;
    let nextDiscountId: number | null = sale.discountId ?? null;
    if (discountId !== undefined) {
      if (discountId === null) {
        discount = null;
        nextDiscountId = null;
      } else {
        discount = await prisma.discount.findUnique({ where: { id: discountId } });
        if (discount && discount.applicableTo.includes(sale.inventoryType)) {
          nextDiscountId = discount.id;
        } else if (sale.inventoryType !== InventoryType.NEW_PHONE) {
          res.status(400).json({ message: 'Invalid or inapplicable discount' });
          return;
        } else {
          discount = null;
          nextDiscountId = Number(discountId);
        }
      }
    }

    let unitPrice = 0;
    if (model === 'phoneVariant') {
      unitPrice = (inventory as PhoneVariant).price;
    } else {
      unitPrice = (inventory as { basePrice: number }).basePrice;
    }

    let totalPrice = sale.totalPrice;
    let normalizedDiscountId = nextDiscountId;
    if (sale.inventoryType === InventoryType.NEW_PHONE && (quantity !== undefined || discountId !== undefined || phoneVariantId !== undefined)) {
      try {
        const applied = await applyNewPhoneDiscount(prisma, {
          discountId: nextDiscountId ?? undefined,
          inventoryId: sale.inventoryId,
          phoneVariantId: model === 'phoneVariant' ? Number((inventory as PhoneVariant).id) : null,
          quantity: quantity !== undefined ? quantity : sale.quantity,
          unitPrice,
        });
        totalPrice = applied.totalPrice;
        normalizedDiscountId = applied.appliedDiscountId;
      } catch (error) {
        res.status(400).json({ message: (error as Error).message });
        return;
      }
    } else if (quantity !== undefined || discountId !== undefined) {
      totalPrice = unitPrice * (quantity !== undefined ? quantity : sale.quantity);
      if (discount) {
        if (discount.discountType === 'FLAT') {
          totalPrice -= (discount.companyDiscount || 0) + (discount.shopDiscount || 0);
        } else if (discount.discountType === 'PERCENTAGE') {
          totalPrice -=
            totalPrice * (((discount.companyDiscount || 0) + (discount.shopDiscount || 0)) / 100);
        }
        if (totalPrice < 0) totalPrice = 0;
      }
    }

    const updatedSale = await prisma.$transaction(async (tx) => {
      const updateData: Record<string, any> = {};
      if (paymentMethod !== undefined) updateData.paymentMethod = paymentMethod;
      if (cardDetails !== undefined)
        updateData.cardDetails = paymentMethod === PaymentMethod.CARD ? cardDetails : null;
      if (upiId !== undefined)
        updateData.upiId = paymentMethod === PaymentMethod.UPI ? upiId : null;
      if (discountId !== undefined || normalizedDiscountId !== (sale.discountId ?? null)) {
        updateData.discountId = normalizedDiscountId;
      }
      if (quantity !== undefined) updateData.quantity = quantity;
      if (totalPrice !== sale.totalPrice) updateData.totalPrice = totalPrice;
      if (status !== undefined) updateData.status = status;
      if (phoneVariantId !== undefined) updateData.phoneVariantId = phoneVariantId;

      const newSale = await tx.sale.update({
        where: { id: Number(id) },
        data: updateData,
        select: {
          id: true,
          customer: { select: { id: true, name: true, phoneNumber: true } },
          employee: { select: { id: true, name: true } },
          store: { select: { id: true, name: true } },
          paymentMethod: true,
          cardDetails: true,
          upiId: true,
          totalPrice: true,
          discount: {
            select: {
              id: true,
              discountType: true,
              companyDiscount: true,
              shopDiscount: true,
            },
          },
          quantity: true,
          inventoryType: true,
          inventoryId: true,
          phoneVariantId: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (quantityDiff !== 0 && sale.inventoryType !== InventoryType.OLD_PHONE) {
        if (model === 'phoneVariant') {
          await tx.phoneVariant.update({
            where: { id: sale.phoneVariantId ?? phoneVariantId },
            data: { stock: { increment: -quantityDiff } },
          });
          const variants = await tx.phoneVariant.findMany({
            where: { newPhoneId: sale.inventoryId, isActive: true },
          });
          const totalStock = variants.reduce((sum, variant) => sum + variant.stock, 0);
          await tx.newPhone.update({
            where: { id: sale.inventoryId },
            data: {
              totalStock,
              availability: totalStock > 0,
            },
          });
        } else if (model === 'newPhone') {
          await tx.newPhone.update({
            where: { id: sale.inventoryId },
            data: {
              totalStock: { increment: -quantityDiff },
              availability: { set: (inventory as NewPhone).totalStock - quantityDiff > 0 },
            },
          });
        } else if (model === 'otherInventory') {
          await tx.otherInventory.update({
            where: { id: sale.inventoryId },
            data: {
              stock: { increment: -quantityDiff },
              sold: { increment: quantityDiff },
            },
          });
        }
      }

      return newSale;
    });

    res.status(200).json({ message: 'Sale updated successfully', sale: updatedSale });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const deleteSale = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const sale = await prisma.sale.findUnique({
      where: { id: Number(id), isActive: true },
    });

    if (!sale) {
      res.status(404).json({ message: 'Sale not found or already inactive' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.sale.update({
        where: { id: Number(id) },
        data: { isActive: false },
      });

      if (sale.inventoryType !== InventoryType.OLD_PHONE) {
        if (sale.inventoryType === InventoryType.NEW_PHONE && sale.phoneVariantId) {
          await tx.phoneVariant.update({
            where: { id: sale.phoneVariantId },
            data: { stock: { increment: sale.quantity }, isActive: true },
          });
          const variants = await tx.phoneVariant.findMany({
            where: { newPhoneId: sale.inventoryId, isActive: true },
          });
          const totalStock = variants.reduce((sum, variant) => sum + variant.stock, 0);
          await tx.newPhone.update({
            where: { id: sale.inventoryId },
            data: {
              totalStock,
              availability: totalStock > 0,
            },
          });
        } else if (sale.inventoryType === InventoryType.NEW_PHONE) {
          await tx.newPhone.update({
            where: { id: sale.inventoryId },
            data: {
              totalStock: { increment: sale.quantity },
            },
          });
        } else {
          await tx.otherInventory.update({
            where: { id: sale.inventoryId },
            data: {
              stock: { increment: sale.quantity },
              sold: { decrement: sale.quantity },
            },
          });
        }
      }
    });

    res.status(200).json({ message: 'Sale deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const getSaleById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const sale = await prisma.sale.findUnique({
      where: { id: Number(id), isActive: true },
      select: {
        id: true,
        customer: { select: { id: true, name: true, phoneNumber: true } },
        employee: { select: { id: true, name: true } },
        store: { select: { id: true, name: true } },
        paymentMethod: true,
        cardDetails: true,
        upiId: true,
        totalPrice: true,
        discount: {
          select: {
            id: true,
            discountType: true,
            discountCardType: true,
            discountDuration: true,
            companyDiscount: true,
            shopDiscount: true,
          },
        },
        quantity: true,
        inventoryType: true,
        inventoryId: true,
        phoneVariantId: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!sale) {
      res.status(404).json({ message: 'Sale not found or inactive' });
      return;
    }

    let inventory: InventoryModel | null = null;
    if (sale.inventoryType === InventoryType.NEW_PHONE && sale.phoneVariantId) {
      inventory = await prisma.phoneVariant.findUnique({
        where: { id: sale.phoneVariantId },
        include: { newPhone: true },
      });
    } else {
      switch (sale.inventoryType) {
        case InventoryType.NEW_PHONE:
          inventory = await prisma.newPhone.findUnique({
            where: { id: sale.inventoryId },
          });
          break;
        case InventoryType.OLD_PHONE:
          inventory = await prisma.oldPhone.findUnique({
            where: { id: sale.inventoryId },
          });
          break;
        default:
          inventory = await prisma.otherInventory.findUnique({
            where: { id: sale.inventoryId },
          });
          break;
      }
    }

    res.status(200).json({
      message: 'Sale retrieved successfully',
      sale: { ...sale, inventory },
    });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const getSales = async (req: Request, res: Response): Promise<void> => {
  try {
    const { page = '1', limit = '15', paymentMethod, status, search, storeId } = req.query;

    const pageNumber = Math.max(parseInt(page as string, 10) || 1, 1);
    const limitNumber = Math.min(Math.max(parseInt(limit as string, 10) || 15, 1), 100);
    const skip = (pageNumber - 1) * limitNumber;

    const where: Prisma.SaleWhereInput = {
      isActive: true,
      inventoryType: InventoryType.OLD_PHONE, // force OLD_PHONE only
    };

    if (
      paymentMethod &&
      Object.values(PaymentMethod).includes(
        paymentMethod as (typeof PaymentMethod)[keyof typeof PaymentMethod]
      )
    ) {
      where.paymentMethod = paymentMethod as (typeof PaymentMethod)[keyof typeof PaymentMethod];
    }

    if (
      status &&
      Object.values(SaleStatus).includes(status as (typeof SaleStatus)[keyof typeof SaleStatus])
    ) {
      where.status = status as (typeof SaleStatus)[keyof typeof SaleStatus];
    }

    if (storeId) {
      const storeIdNum = Number(storeId);
      if (Number.isNaN(storeIdNum)) {
        res.status(400).json({ message: 'storeId must be a number' });
        return;
      }
      // (Optional) validate store active
      const store = await prisma.store.findUnique({
        where: { id: storeIdNum, isActive: true },
        select: { id: true },
      });
      if (!store) {
        res.status(400).json({ message: 'Invalid or inactive store ID' });
        return;
      }
      where.storeId = storeIdNum;
    }

    // Search by customer name or phone
    if (search && typeof search === 'string') {
      where.customer = {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { phoneNumber: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const [sales, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        skip,
        take: limitNumber,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          paymentMethod: true,
          totalPrice: true,
          status: true,
          customer: { select: { id: true, name: true } },
          store: { select: { id: true, name: true } },
          employee: { select: { id: true, name: true } },
        },
      }),
      prisma.sale.count({ where }),
    ]);

    res.status(200).json({
      message: 'Sales retrieved successfully',
      sales,
      total,
      page: pageNumber,
      limit: limitNumber,
      totalPages: Math.ceil(total / limitNumber),
    });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

// ==================== NEW PHONE SALES ====================

export const createNewPhoneSale = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      customerId,
      inventoryId,
      phoneVariantId,
      quantity = 1,
      paymentMethod,
      upiId,
      cardDetails,
      discountId,
    } = req.body;

    const employeeId = req.user?.id;

    const user = await prisma.user.findUnique({ where: { id: employeeId ?? 0, isActive: true } });
    if (!user || !user.storeId) {
      res.status(400).json({ message: 'Invalid/inactive employee or no store assigned' });
      return;
    }

    const customer = await prisma.customer.findUnique({ where: { id: Number(customerId) } });
    if (!customer) {
      res.status(404).json({ message: 'Customer not found, please register first' });
      return;
    }

    // Payment validations
    if (!paymentMethod) {
      res.status(400).json({ message: 'paymentMethod is required' });
      return;
    }
    if (paymentMethod === PaymentMethod.UPI && !upiId) {
      res.status(400).json({ message: 'upiId is required for UPI payments' });
      return;
    }
    if (paymentMethod === PaymentMethod.CARD) {
      const err = ensureCardFields(cardDetails);
      if (err) {
        res.status(400).json({ message: err });
        return;
      }
    }

    let unitPrice = 0;
    let actualPhoneVariantId: number | null = null;

    if (phoneVariantId) {
      const variant = await prisma.phoneVariant.findUnique({
        where: { id: Number(phoneVariantId), isActive: true },
        include: { newPhone: true },
      });
      if (!variant || variant.newPhoneId !== Number(inventoryId)) {
        res
          .status(404)
          .json({ message: 'Phone variant not found or does not belong to the specified phone' });
        return;
      }
      if (variant.stock < Number(quantity)) {
        res.status(400).json({ message: 'Insufficient stock for this variant' });
        return;
      }
      unitPrice = variant.price;
      actualPhoneVariantId = variant.id;
    } else {
      const newPhone = await prisma.newPhone.findUnique({
        where: { id: Number(inventoryId), isActive: true, availability: true },
      });
      if (!newPhone) {
        res.status(404).json({ message: 'New phone not found or unavailable' });
        return;
      }
      if (newPhone.totalStock < Number(quantity)) {
        res.status(400).json({ message: 'Insufficient stock' });
        return;
      }
      unitPrice = newPhone.basePrice;
    }

    let appliedDiscountId: number | null = null;
    let totalPrice = unitPrice * Number(quantity);
    try {
      const applied = await applyNewPhoneDiscount(prisma, {
        discountId: discountId ? Number(discountId) : undefined,
        inventoryId: Number(inventoryId),
        phoneVariantId: actualPhoneVariantId,
        quantity: Number(quantity),
        unitPrice,
      });
      appliedDiscountId = applied.appliedDiscountId;
      totalPrice = applied.totalPrice;
    } catch (error) {
      res.status(400).json({ message: (error as Error).message });
      return;
    }

    const sale = await prisma.$transaction(async (tx) => {
      const newSale = await tx.sale.create({
        data: {
          customerId: Number(customerId),
          employeeId: Number(employeeId),
          storeId: Number(user.storeId),
          paymentMethod,
          cardDetails: paymentMethod === PaymentMethod.CARD ? cardDetails : undefined,
          upiId: paymentMethod === PaymentMethod.UPI ? upiId : undefined,
          totalPrice,
          discountId: appliedDiscountId,
          quantity: Number(quantity),
          inventoryType: InventoryType.NEW_PHONE,
          inventoryId: Number(inventoryId),
          phoneVariantId: actualPhoneVariantId,
          status: SaleStatus.COMPLETED,
        },
        select: {
          id: true,
          customer: { select: { id: true, name: true, phoneNumber: true } },
          employee: { select: { id: true, name: true } },
          store: { select: { id: true, name: true } },
          paymentMethod: true,
          totalPrice: true,
          quantity: true,
          inventoryType: true,
          inventoryId: true,
          phoneVariantId: true,
          status: true,
          createdAt: true,
        },
      });

      // Update stock
      if (actualPhoneVariantId) {
        await tx.phoneVariant.update({
          where: { id: actualPhoneVariantId },
          data: { stock: { decrement: Number(quantity) } },
        });
        const variants = await tx.phoneVariant.findMany({
          where: { newPhoneId: Number(inventoryId), isActive: true },
        });
        const totalStock = variants.reduce((sum, v) => sum + v.stock, 0);
        await tx.newPhone.update({
          where: { id: Number(inventoryId) },
          data: { totalStock, availability: totalStock > 0 },
        });
      } else {
        await tx.newPhone.update({
          where: { id: Number(inventoryId) },
          data: {
            totalStock: { decrement: Number(quantity) },
          },
        });
      }

      return newSale;
    });

    await handleCRMEvent(CRMEvent.SALE_COMPLETED, {
      customerId: Number(customerId),
      userId: Number(employeeId),
    });

    res.status(201).json({ message: 'New phone sale created successfully', sale });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const bulkAddNewPhoneSales = async (req: Request, res: Response): Promise<void> => {
  try {
    const { customerId, paymentMethod, upiId, cardDetails, items } = req.body as {
      customerId: number;
      paymentMethod: (typeof PaymentMethod)[keyof typeof PaymentMethod];
      upiId?: string;
      cardDetails?: any;
      items: {
        inventoryId: number;
        phoneVariantId?: number;
        quantity?: number;
        discountId?: number;
      }[];
    };

    const employeeId = req.user?.id;

    const user = await prisma.user.findUnique({ where: { id: employeeId ?? 0, isActive: true } });
    if (!user || !user.storeId) {
      res.status(400).json({ message: 'Invalid/inactive employee or no store assigned' });
      return;
    }

    const customer = await prisma.customer.findUnique({ where: { id: Number(customerId) } });
    if (!customer) {
      res.status(404).json({ message: 'Customer not found, please register first' });
      return;
    }

    if (!paymentMethod) {
      res.status(400).json({ message: 'paymentMethod is required' });
      return;
    }
    if (paymentMethod === PaymentMethod.UPI && !upiId) {
      res.status(400).json({ message: 'upiId is required for UPI payments' });
      return;
    }
    if (paymentMethod === PaymentMethod.CARD) {
      const err = ensureCardFields(cardDetails);
      if (err) {
        res.status(400).json({ message: err });
        return;
      }
    }

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ message: 'items[] is required' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const created: any[] = [];

      for (const item of items) {
        const inventoryId = Number(item.inventoryId);
        const qty = Number(item.quantity ?? 1);
        let unitPrice = 0;
        let actualPhoneVariantId: number | null = null;

        if (item.phoneVariantId) {
          const variant = await tx.phoneVariant.findUnique({
            where: { id: Number(item.phoneVariantId), isActive: true },
          });
          if (!variant || variant.newPhoneId !== inventoryId) {
            throw new Error(`Variant ${item.phoneVariantId} not found or mismatch`);
          }
          if (variant.stock < qty) {
            throw new Error(`Insufficient stock for variant ${item.phoneVariantId}`);
          }
          unitPrice = variant.price;
          actualPhoneVariantId = variant.id;
        } else {
          const newPhone = await tx.newPhone.findUnique({
            where: { id: inventoryId, isActive: true },
          });
          if (!newPhone) {
            throw new Error(`New phone ${inventoryId} not found`);
          }
          if (newPhone.totalStock < qty) {
            throw new Error(`Insufficient stock for phone ${inventoryId}`);
          }
          unitPrice = newPhone.basePrice;
        }

        const applied = await applyNewPhoneDiscount(tx, {
          discountId: item.discountId ? Number(item.discountId) : undefined,
          inventoryId,
          phoneVariantId: actualPhoneVariantId,
          quantity: qty,
          unitPrice,
        });
        const totalPrice = applied.totalPrice;
        const appliedDiscountId = applied.appliedDiscountId;

        const sale = await tx.sale.create({
          data: {
            customerId: Number(customerId),
            employeeId: Number(employeeId),
            storeId: Number(user.storeId),
            paymentMethod,
            cardDetails: paymentMethod === PaymentMethod.CARD ? cardDetails : undefined,
            upiId: paymentMethod === PaymentMethod.UPI ? upiId : undefined,
            totalPrice,
            discountId: appliedDiscountId,
            quantity: qty,
            inventoryType: InventoryType.NEW_PHONE,
            inventoryId,
            phoneVariantId: actualPhoneVariantId,
            status: SaleStatus.COMPLETED,
          },
          select: {
            id: true,
            inventoryId: true,
            phoneVariantId: true,
            totalPrice: true,
            quantity: true,
            createdAt: true,
          },
        });

        // Update stock
        if (actualPhoneVariantId) {
          await tx.phoneVariant.update({
            where: { id: actualPhoneVariantId },
            data: { stock: { decrement: qty } },
          });
          const variants = await tx.phoneVariant.findMany({
            where: { newPhoneId: inventoryId, isActive: true },
          });
          const totalStock = variants.reduce((sum, v) => sum + v.stock, 0);
          await tx.newPhone.update({
            where: { id: inventoryId },
            data: { totalStock, availability: totalStock > 0 },
          });
        } else {
          await tx.newPhone.update({
            where: { id: inventoryId },
            data: { totalStock: { decrement: qty } },
          });
        }

        created.push(sale);
      }

      return created;
    });

    await handleCRMEvent(CRMEvent.SALE_COMPLETED, {
      customerId: Number(customerId),
      userId: Number(employeeId),
    });

    res.status(201).json({
      message: 'New phone sales created successfully',
      sales: result,
    });
  } catch (error) {
    if (error instanceof Error && /discount|stock|not found|mismatch/i.test(error.message)) {
      res.status(400).json({ message: error.message });
      return;
    }
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const getNewPhoneSales = async (req: Request, res: Response): Promise<void> => {
  try {
    const { page = '1', limit = '15', paymentMethod, status, search, storeId } = req.query;

    const pageNumber = Math.max(parseInt(page as string, 10) || 1, 1);
    const limitNumber = Math.min(Math.max(parseInt(limit as string, 10) || 15, 1), 100);
    const skip = (pageNumber - 1) * limitNumber;

    const where: Prisma.SaleWhereInput = {
      isActive: true,
      inventoryType: InventoryType.NEW_PHONE,
    };

    if (paymentMethod && Object.values(PaymentMethod).includes(paymentMethod as any)) {
      where.paymentMethod = paymentMethod as (typeof PaymentMethod)[keyof typeof PaymentMethod];
    }

    if (status && Object.values(SaleStatus).includes(status as any)) {
      where.status = status as (typeof SaleStatus)[keyof typeof SaleStatus];
    }

    if (storeId) {
      where.storeId = Number(storeId);
    }

    if (search && typeof search === 'string') {
      where.customer = {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { phoneNumber: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const [sales, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        skip,
        take: limitNumber,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          paymentMethod: true,
          totalPrice: true,
          quantity: true,
          status: true,
          phoneVariantId: true,
          customer: { select: { id: true, name: true } },
          store: { select: { id: true, name: true } },
          employee: { select: { id: true, name: true } },
        },
      }),
      prisma.sale.count({ where }),
    ]);

    res.status(200).json({
      message: 'New phone sales retrieved successfully',
      sales,
      total,
      page: pageNumber,
      limit: limitNumber,
      totalPages: Math.ceil(total / limitNumber),
    });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

// ==================== OTHER INVENTORY SALES ====================

export const createOtherInventorySale = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      customerId,
      inventoryType,
      inventoryId,
      quantity = 1,
      paymentMethod,
      upiId,
      cardDetails,
      discountId,
    } = req.body;

    const employeeId = req.user?.id;

    const user = await prisma.user.findUnique({ where: { id: employeeId ?? 0, isActive: true } });
    if (!user || !user.storeId) {
      res.status(400).json({ message: 'Invalid/inactive employee or no store assigned' });
      return;
    }

    const customer = await prisma.customer.findUnique({ where: { id: Number(customerId) } });
    if (!customer) {
      res.status(404).json({ message: 'Customer not found, please register first' });
      return;
    }

    // Ensure it's not NEW_PHONE or OLD_PHONE
    if (inventoryType === InventoryType.NEW_PHONE || inventoryType === InventoryType.OLD_PHONE) {
      res
        .status(400)
        .json({ message: 'Use dedicated endpoints for NEW_PHONE and OLD_PHONE sales' });
      return;
    }

    const inventory = await prisma.otherInventory.findUnique({
      where: { id: Number(inventoryId), isActive: true, availability: true },
    });
    if (!inventory) {
      res.status(404).json({ message: 'Inventory not found or unavailable' });
      return;
    }

    if (inventory.stock < Number(quantity)) {
      res.status(400).json({ message: 'Insufficient stock' });
      return;
    }

    // Payment validations
    if (!paymentMethod) {
      res.status(400).json({ message: 'paymentMethod is required' });
      return;
    }
    if (paymentMethod === PaymentMethod.UPI && !upiId) {
      res.status(400).json({ message: 'upiId is required for UPI payments' });
      return;
    }
    if (paymentMethod === PaymentMethod.CARD) {
      const err = ensureCardFields(cardDetails);
      if (err) {
        res.status(400).json({ message: err });
        return;
      }
    }

    let totalPrice = inventory.basePrice * Number(quantity);
    let appliedDiscountId: number | null = null;

    if (discountId) {
      const discount = await prisma.discount.findUnique({ where: { id: discountId } });
      if (discount && discount.applicableTo.includes(inventoryType)) {
        appliedDiscountId = discount.id;
        if (discount.discountType === 'FLAT') {
          totalPrice -= (discount.companyDiscount || 0) + (discount.shopDiscount || 0);
        } else if (discount.discountType === 'PERCENTAGE') {
          totalPrice -=
            totalPrice * (((discount.companyDiscount || 0) + (discount.shopDiscount || 0)) / 100);
        }
        if (totalPrice < 0) totalPrice = 0;
      }
    }

    const sale = await prisma.$transaction(async (tx) => {
      const newSale = await tx.sale.create({
        data: {
          customerId: Number(customerId),
          employeeId: Number(employeeId),
          storeId: Number(user.storeId),
          paymentMethod,
          cardDetails: paymentMethod === PaymentMethod.CARD ? cardDetails : undefined,
          upiId: paymentMethod === PaymentMethod.UPI ? upiId : undefined,
          totalPrice,
          discountId: appliedDiscountId,
          quantity: Number(quantity),
          inventoryType,
          inventoryId: Number(inventoryId),
          phoneVariantId: null,
          status: SaleStatus.COMPLETED,
        },
        select: {
          id: true,
          customer: { select: { id: true, name: true, phoneNumber: true } },
          employee: { select: { id: true, name: true } },
          store: { select: { id: true, name: true } },
          paymentMethod: true,
          totalPrice: true,
          quantity: true,
          inventoryType: true,
          inventoryId: true,
          status: true,
          createdAt: true,
        },
      });

      // Update stock
      await tx.otherInventory.update({
        where: { id: Number(inventoryId) },
        data: {
          stock: { decrement: Number(quantity) },
          sold: { increment: Number(quantity) },
        },
      });

      return newSale;
    });

    await handleCRMEvent(CRMEvent.SALE_COMPLETED, {
      customerId: Number(customerId),
      userId: Number(employeeId),
    });

    res.status(201).json({ message: 'Other inventory sale created successfully', sale });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const bulkAddOtherInventorySales = async (req: Request, res: Response): Promise<void> => {
  try {
    const { customerId, paymentMethod, upiId, cardDetails, items } = req.body as {
      customerId: number;
      paymentMethod: (typeof PaymentMethod)[keyof typeof PaymentMethod];
      upiId?: string;
      cardDetails?: any;
      items: {
        inventoryType: string;
        inventoryId: number;
        quantity?: number;
        discountId?: number;
      }[];
    };

    const employeeId = req.user?.id;

    const user = await prisma.user.findUnique({ where: { id: employeeId ?? 0, isActive: true } });
    if (!user || !user.storeId) {
      res.status(400).json({ message: 'Invalid/inactive employee or no store assigned' });
      return;
    }

    const customer = await prisma.customer.findUnique({ where: { id: Number(customerId) } });
    if (!customer) {
      res.status(404).json({ message: 'Customer not found, please register first' });
      return;
    }

    if (!paymentMethod) {
      res.status(400).json({ message: 'paymentMethod is required' });
      return;
    }
    if (paymentMethod === PaymentMethod.UPI && !upiId) {
      res.status(400).json({ message: 'upiId is required for UPI payments' });
      return;
    }
    if (paymentMethod === PaymentMethod.CARD) {
      const err = ensureCardFields(cardDetails);
      if (err) {
        res.status(400).json({ message: err });
        return;
      }
    }

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ message: 'items[] is required' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const created: any[] = [];

      for (const item of items) {
        if (
          item.inventoryType === InventoryType.NEW_PHONE ||
          item.inventoryType === InventoryType.OLD_PHONE
        ) {
          throw new Error('Use dedicated endpoints for NEW_PHONE and OLD_PHONE sales');
        }

        const inventoryId = Number(item.inventoryId);
        const qty = Number(item.quantity ?? 1);

        const inventory = await tx.otherInventory.findUnique({
          where: { id: inventoryId, isActive: true },
        });
        if (!inventory) {
          throw new Error(`Inventory ${inventoryId} not found`);
        }
        if (inventory.stock < qty) {
          throw new Error(`Insufficient stock for inventory ${inventoryId}`);
        }

        let totalPrice = inventory.basePrice * qty;
        let appliedDiscountId: number | null = null;

        if (item.discountId) {
          const discount = await tx.discount.findUnique({ where: { id: item.discountId } });
          if (discount && discount.applicableTo.includes(item.inventoryType as any)) {
            appliedDiscountId = discount.id;
            if (discount.discountType === 'FLAT') {
              totalPrice -= (discount.companyDiscount || 0) + (discount.shopDiscount || 0);
            } else if (discount.discountType === 'PERCENTAGE') {
              totalPrice -=
                totalPrice *
                (((discount.companyDiscount || 0) + (discount.shopDiscount || 0)) / 100);
            }
            if (totalPrice < 0) totalPrice = 0;
          }
        }

        const sale = await tx.sale.create({
          data: {
            customerId: Number(customerId),
            employeeId: Number(employeeId),
            storeId: Number(user.storeId),
            paymentMethod,
            cardDetails: paymentMethod === PaymentMethod.CARD ? cardDetails : undefined,
            upiId: paymentMethod === PaymentMethod.UPI ? upiId : undefined,
            totalPrice,
            discountId: appliedDiscountId,
            quantity: qty,
            inventoryType: item.inventoryType as any,
            inventoryId,
            phoneVariantId: null,
            status: SaleStatus.COMPLETED,
          },
          select: {
            id: true,
            inventoryType: true,
            inventoryId: true,
            totalPrice: true,
            quantity: true,
            createdAt: true,
          },
        });

        // Update stock
        await tx.otherInventory.update({
          where: { id: inventoryId },
          data: {
            stock: { decrement: qty },
            sold: { increment: qty },
          },
        });

        created.push(sale);
      }

      return created;
    });

    await handleCRMEvent(CRMEvent.SALE_COMPLETED, {
      customerId: Number(customerId),
      userId: Number(employeeId),
    });

    res.status(201).json({
      message: 'Other inventory sales created successfully',
      sales: result,
    });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const getOtherInventorySales = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      page = '1',
      limit = '15',
      paymentMethod,
      status,
      search,
      storeId,
      inventoryType,
    } = req.query;

    const pageNumber = Math.max(parseInt(page as string, 10) || 1, 1);
    const limitNumber = Math.min(Math.max(parseInt(limit as string, 10) || 15, 1), 100);
    const skip = (pageNumber - 1) * limitNumber;

    const where: Prisma.SaleWhereInput = {
      isActive: true,
      inventoryType: { notIn: [InventoryType.NEW_PHONE, InventoryType.OLD_PHONE] },
    };

    if (
      inventoryType &&
      inventoryType !== InventoryType.NEW_PHONE &&
      inventoryType !== InventoryType.OLD_PHONE
    ) {
      where.inventoryType = inventoryType as any;
    }

    if (paymentMethod && Object.values(PaymentMethod).includes(paymentMethod as any)) {
      where.paymentMethod = paymentMethod as (typeof PaymentMethod)[keyof typeof PaymentMethod];
    }

    if (status && Object.values(SaleStatus).includes(status as any)) {
      where.status = status as (typeof SaleStatus)[keyof typeof SaleStatus];
    }

    if (storeId) {
      where.storeId = Number(storeId);
    }

    if (search && typeof search === 'string') {
      where.customer = {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { phoneNumber: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const [sales, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        skip,
        take: limitNumber,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          paymentMethod: true,
          totalPrice: true,
          quantity: true,
          inventoryType: true,
          status: true,
          customer: { select: { id: true, name: true } },
          store: { select: { id: true, name: true } },
          employee: { select: { id: true, name: true } },
        },
      }),
      prisma.sale.count({ where }),
    ]);

    res.status(200).json({
      message: 'Other inventory sales retrieved successfully',
      sales,
      total,
      page: pageNumber,
      limit: limitNumber,
      totalPages: Math.ceil(total / limitNumber),
    });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

// ==================== ALL SALES (combined, today by default) ====================

export const getAllSales = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      page = '1',
      limit = '15',
      paymentMethod,
      status,
      storeId,
      inventoryType,
      startDate,
      endDate,
      employeeId,
      customerName,
      phoneNumber,
      search,
    } = req.query;

    const pageNumber = Math.max(parseInt(page as string, 10) || 1, 1);
    const limitNumber = Math.min(Math.max(parseInt(limit as string, 10) || 15, 1), 100);
    const skip = (pageNumber - 1) * limitNumber;

    const where: Prisma.SaleWhereInput = {
      isActive: true,
    };

    if (startDate || endDate) {
      const createdAt: Prisma.DateTimeFilter = {};

      if (startDate) {
        createdAt.gte = new Date(`${startDate as string}T00:00:00.000`);
      }
      if (endDate) {
        createdAt.lte = new Date(`${endDate as string}T23:59:59.999`);
      }

      where.createdAt = createdAt;
    }

    if (inventoryType && Object.values(InventoryType).includes(inventoryType as any)) {
      where.inventoryType = inventoryType as any;
    }

    if (paymentMethod && Object.values(PaymentMethod).includes(paymentMethod as any)) {
      where.paymentMethod = paymentMethod as any;
    }

    if (status && Object.values(SaleStatus).includes(status as any)) {
      where.status = status as any;
    }

    if (storeId) {
      where.storeId = Number(storeId);
    }

    if (employeeId) {
      where.employeeId = Number(employeeId);
    }

    // Customer filters — specific fields take priority over generic search
    if (customerName || phoneNumber) {
      where.customer = {
        ...(customerName ? { name: { contains: customerName as string, mode: 'insensitive' } } : {}),
        ...(phoneNumber ? { phoneNumber: { contains: phoneNumber as string, mode: 'insensitive' } } : {}),
      };
    } else if (search && typeof search === 'string') {
      where.customer = {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { phoneNumber: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const [sales, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        skip,
        take: limitNumber,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          paymentMethod: true,
          totalPrice: true,
          quantity: true,
          status: true,
          inventoryType: true,
          inventoryId: true,
          phoneVariantId: true,
          customer: { select: { id: true, name: true, phoneNumber: true } },
          store: { select: { id: true, name: true } },
          employee: { select: { id: true, name: true } },
        },
      }),
      prisma.sale.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limitNumber);

    res.status(200).json({
      message: 'Sales retrieved successfully',
      sales,
      total,
      page: pageNumber,
      limit: limitNumber,
      totalPages,
    });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const BILL_SHARE_TTL_MS = 24 * 60 * 60 * 1000;

function getBillShareSecret(): string {
  return process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'erp-sys-bill-share-secret';
}

function formatBillNo(saleId: number, createdAt: Date | string): string {
  const date = new Date(createdAt);
  const year = Number.isNaN(date.getTime()) ? new Date().getFullYear() : date.getFullYear();
  return `BL-${year}-${String(saleId).padStart(4, '0')}`;
}

interface BillSnapshot {
  billNo: string
  customerName: string
  customerPhone: string
  itemName: string
  amount: number
  paymentMethod: string
  soldBy: string
  timeLabel: string
}

function signBillShareToken(
  saleId?: number,
  snapshot?: BillSnapshot,
): { token: string; expiresAt: string } {
  const exp = Date.now() + BILL_SHARE_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({ ...(saleId ? { saleId } : {}), ...(snapshot ? { snapshot } : {}), nonce, exp }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getBillShareSecret()).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

function verifyBillShareToken(
  token: string,
): { saleId?: number; snapshot?: BillSnapshot } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expected = crypto
    .createHmac('sha256', getBillShareSecret())
    .update(payload)
    .digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      saleId?: number;
      snapshot?: BillSnapshot;
      exp?: number;
    };
    if ((!decoded.saleId && !decoded.snapshot) || !decoded.exp || Date.now() > decoded.exp) {
      return null;
    }
    return { saleId: decoded.saleId, snapshot: decoded.snapshot };
  } catch {
    return null;
  }
}

export const createSaleWhatsAppLink = async (req: Request, res: Response): Promise<void> => {
  try {
    const saleId = Number(req.params.id);
    const isValidInt32 = Number.isInteger(saleId) && saleId > 0 && saleId <= 2147483647;
    const body = (req.body ?? {}) as Partial<BillSnapshot>;

    const sale = isValidInt32
      ? await prisma.sale.findUnique({
          where: { id: saleId },
          select: {
            id: true,
            totalPrice: true,
            paymentMethod: true,
            createdAt: true,
            customer: { select: { name: true, phoneNumber: true } },
            store: { select: { name: true } },
          },
        })
      : null;

    if (!sale && !body.billNo) {
      res.status(404).json({ message: 'Sale not found' });
      return;
    }

    const billNo = sale ? formatBillNo(sale.id, sale.createdAt) : String(body.billNo);
    const snapshot: BillSnapshot | undefined = sale
      ? undefined
      : {
          billNo,
          customerName: String(body.customerName || 'Walk-in'),
          customerPhone: String(body.customerPhone || ''),
          itemName: String(body.itemName || 'Phone'),
          amount: Number(body.amount || 0),
          paymentMethod: String(body.paymentMethod || 'UPI'),
          soldBy: String(body.soldBy || 'Staff'),
          timeLabel: String(body.timeLabel || new Date().toLocaleDateString('en-IN')),
        };

    const { token, expiresAt } = signBillShareToken(sale?.id, snapshot);
    const forwardedProto = req.headers['x-forwarded-proto'];
    const forwardedHost = req.headers['x-forwarded-host'];
    const proto = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto || req.protocol;
    const host = Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost || req.get('host');
    const configuredBase = (process.env.PUBLIC_API_URL || process.env.APP_BASE_URL || '').replace(
      /\/+$/,
      '',
    );
    const baseUrl = configuredBase || `${proto}://${host}`;
    const shareUrl = `${baseUrl}/api/v1/sales/share/${token}`;

    const rawPhone = String(sale?.customer?.phoneNumber ?? body.customerPhone ?? '').replace(/\D/g, '');
    const cleanPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const customerName = sale?.customer?.name ?? body.customerName ?? 'Customer';
    const totalPrice = Number(sale?.totalPrice ?? body.amount ?? 0);
    const paymentMethod = String(sale?.paymentMethod ?? body.paymentMethod ?? 'UPI');
    const amountFormatted = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(totalPrice);

    const message = `Hi ${customerName}, thank you for shopping at ERP SYS!\nBill ${billNo} (${amountFormatted} via ${paymentMethod}).\n\nView & download your bill (valid for 24 hours):\n${shareUrl}`;
    const whatsappUrl =
      cleanPhone.length >= 10
        ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`;

    res.status(200).json({
      success: true,
      data: {
        billNo,
        shareUrl,
        whatsappUrl,
        expiresAt,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const viewSharedBill = async (req: Request, res: Response): Promise<void> => {
  try {
    const verified = verifyBillShareToken(req.params.token || '');
    if (!verified) {
      res
        .status(410)
        .type('html')
        .send(
          '<!doctype html><html><body style="font-family:system-ui,sans-serif;padding:40px;text-align:center;"><h2>Link expired</h2><p>This bill link is only valid for 24 hours.</p></body></html>',
        );
      return;
    }

    const sale = verified.saleId
      ? await prisma.sale.findUnique({
          where: { id: verified.saleId },
          select: {
            id: true,
            totalPrice: true,
            paymentMethod: true,
            status: true,
            quantity: true,
            inventoryType: true,
            createdAt: true,
            customer: { select: { name: true, phoneNumber: true } },
            employee: { select: { name: true } },
            store: {
              select: { name: true, address: true, city: true, state: true, phoneNumber: true },
            },
          },
        })
      : null;

    const snap = verified.snapshot;
    if (!sale && !snap) {
      res.status(404).type('html').send('<p>Bill not found.</p>');
      return;
    }

    const billNo = sale ? formatBillNo(sale.id, sale.createdAt) : (snap?.billNo ?? 'BL-0000');
    const totalAmount = Number(sale ? sale.totalPrice : (snap?.amount ?? 0));
    const beforeTax = Number((totalAmount / 1.18).toFixed(2));
    const totalTax = Number((totalAmount - beforeTax).toFixed(2));
    const cgst = Number((totalTax / 2).toFixed(2));
    const sgst = Number((totalTax - cgst).toFixed(2));
    const fmt = (n: number) =>
      new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(n);
    const dateText = sale
      ? new Date(sale.createdAt).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : (snap?.timeLabel ?? '');
    const storeName = sale?.store?.name ?? 'Main Store';
    const storeLocation =
      [sale?.store?.address, sale?.store?.city, sale?.store?.state].filter(Boolean).join(', ') ||
      'Kalawad Road, Rajkot, Gujarat';
    const storePhone = sale?.store?.phoneNumber ?? '[STORE PHONE]';
    const customerName = sale?.customer?.name ?? snap?.customerName ?? 'Walk-in';
    const customerPhone = sale?.customer?.phoneNumber ?? snap?.customerPhone ?? 'No number';
    const soldBy = sale?.employee?.name ?? snap?.soldBy ?? 'Staff';
    const qty = sale?.quantity ?? 1;
    const payMethod = sale?.paymentMethod ?? snap?.paymentMethod ?? 'UPI';
    const itemLabel = sale
      ? sale.inventoryType === 'OLD_PHONE'
        ? 'Old Phone'
        : sale.inventoryType === 'OTHER_INVENTORY'
          ? 'Accessory'
          : 'New Phone'
      : (snap?.itemName ?? 'Phone');

    res
      .status(200)
      .type('html')
      .send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${billNo} · ERP SYS</title>
<meta name="description" content="Tax invoice ${billNo} for ${customerName} · ${fmt(totalAmount)} (Valid for 24 hours)">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ERP SYS">
<meta property="og:title" content="${billNo} · ERP SYS Tax Invoice">
<meta property="og:description" content="Bill for ${customerName} · ${itemLabel} · ${fmt(totalAmount)} (Valid for 24 hours)">
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #fafafd; color: #15131f; margin: 0; padding: 24px 16px; }
  .toolbar { max-width: 780px; margin: 0 auto 16px; display: flex; justify-content: flex-end; gap: 8px; }
  .btn { border: 1px solid #eceaf4; background: #fff; color: #15131f; border-radius: 999px; padding: 8px 16px; font-size: 12px; font-weight: 700; cursor: pointer; }
  .btn-primary { background: #5b4bff; color: #fff; border-color: #5b4bff; }
  .sheet { max-width: 780px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 36px; border: 1px solid #eceaf4; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
  .grid3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin-top: 28px; font-size: 12px; color: #6b6880; }
  .grid3 strong { color: #15131f; display: block; margin-bottom: 4px; }
  .meta-row { display: flex; justify-content: space-between; margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; margin-top: 28px; font-size: 12px; }
  th { background: #f7f6fb; color: #6b6880; text-align: left; padding: 10px 12px; }
  td { padding: 14px 12px; border-bottom: 1px solid #eceaf4; }
  .right { text-align: right; }
  .center { text-align: center; }
  .summary { max-width: 300px; margin: 20px 0 0 auto; font-size: 12px; }
  .summary-row { display: flex; justify-content: space-between; margin-bottom: 8px; color: #6b6880; }
  .summary-total { display: flex; justify-content: space-between; border-top: 1px solid #eceaf4; padding-top: 10px; font-weight: 800; font-size: 15px; color: #15131f; }
  footer { margin-top: 48px; padding-top: 18px; border-top: 1px solid #eceaf4; display: flex; justify-content: space-between; align-items: flex-end; font-size: 11px; color: #6b6880; }
  @media print { body { background: #fff; padding: 0; } .toolbar { display: none; } .sheet { border: none; padding: 0; } }
  @media (max-width: 640px) { .grid3 { grid-template-columns: 1fr; } .sheet { padding: 20px; } }
</style>
</head>
<body>
  <div class="toolbar">
    <button class="btn" onclick="downloadImage()">Download Image</button>
    <button class="btn btn-primary" onclick="downloadPdf()">Download PDF</button>
  </div>
  <article class="sheet">
    <div class="top">
      <div><div style="font-size:22px;font-weight:900;">ERP SYS</div></div>
      <div class="right"><div style="font-size:22px;font-weight:800;">Tax invoice</div></div>
    </div>
    <div class="grid3">
      <div><strong>${storeName}</strong><div>${storeLocation}</div><div>Phone ${storePhone}</div></div>
      <div><strong>Bill to</strong><div>${customerName}</div><div>${customerPhone}</div></div>
      <div>
        <div class="meta-row"><span>Bill no.</span><strong style="margin:0;">${billNo}</strong></div>
        <div class="meta-row"><span>Date</span><strong style="margin:0;">${dateText}</strong></div>
        <div class="meta-row"><span>Sold by</span><strong style="margin:0;">${soldBy}</strong></div>
      </div>
    </div>
    <table>
      <thead>
        <tr><th>Item</th><th class="center">HSN</th><th class="center">Qty</th><th class="right">Rate</th><th class="right">Amount</th></tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>${itemLabel}</strong></td>
          <td class="center">[HSN]</td>
          <td class="center">${qty}</td>
          <td class="right">${fmt(totalAmount)}</td>
          <td class="right"><strong>${fmt(totalAmount)}</strong></td>
        </tr>
      </tbody>
    </table>
    <div class="summary">
      <div class="summary-row"><span>Amount before tax</span><strong>${fmt(beforeTax)}</strong></div>
      <div class="summary-row"><span>CGST 9%</span><strong>${fmt(cgst)}</strong></div>
      <div class="summary-row"><span>SGST 9%</span><strong>${fmt(sgst)}</strong></div>
      <div class="summary-total"><span>Total paid by ${payMethod}</span><span>${fmt(totalAmount)}</span></div>
    </div>
    <footer>
      <div>Warranty: 1 year company + 6 months shop. (Link valid for 24 hours)</div>
      <div style="text-align:center;"><div style="width:140px;height:28px;border-bottom:1px solid #bbb;margin-bottom:6px;"></div><div>For ERP SYS</div></div>
    </footer>
  </article>
  <script>
    function downloadImage() {
      var c = document.createElement('canvas'); c.width = 1120; c.height = 760;
      var ctx = c.getContext('2d'); ctx.scale(2, 2);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 560, 380);
      ctx.strokeStyle = '#eceaf4'; ctx.strokeRect(16, 16, 528, 348);
      ctx.fillStyle = '#15131f'; ctx.font = '800 20px system-ui, sans-serif'; ctx.fillText('ERP SYS · Tax invoice', 32, 50);
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText('Bill no: ${billNo}', 32, 92);
      ctx.fillText('Customer: ${customerName} (${customerPhone})', 32, 122);
      ctx.fillText('Item: ${itemLabel} (Qty ${qty})', 32, 152);
      ctx.fillText('Total (${payMethod}): ${fmt(totalAmount)}', 32, 182);
      ctx.fillText('Date: ${dateText} · Sold by: ${soldBy}', 32, 212);
      ctx.fillStyle = '#6b6880'; ctx.fillText('For ERP SYS', 450, 338);
      var a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = '${billNo}.png'; a.click();
    }
    function downloadPdf() {
      function esc(s) { return String(s).replace(/[^\\x20-\\x7E]/g, ' ').replace(/\\\\/g, '\\\\\\\\').replace(/\\(/g, '\\\\(').replace(/\\)/g, '\\\\)'); }
      function txt(ops, t, x, y, f, sz) { ops.push('BT /' + f + ' ' + sz + ' Tf 0.08 0.07 0.12 rg 1 0 0 1 ' + x + ' ' + y + ' Tm (' + esc(t) + ') Tj ET'); }
      var ops = [];
      txt(ops, 'ERP SYS', 48, 770, 'F2', 20);
      txt(ops, 'Tax invoice', 450, 772, 'F2', 18);
      ops.push('0.92 0.91 0.96 RG 1 w 48 750 m 547 750 l S');
      txt(ops, '${storeName}', 48, 725, 'F2', 10);
      txt(ops, '${storeLocation}', 48, 710, 'F1', 9.5);
      txt(ops, 'Phone ${storePhone}', 48, 696, 'F1', 9.5);
      txt(ops, 'Bill to: ${customerName} (${customerPhone})', 235, 725, 'F1', 9.5);
      txt(ops, 'Bill no: ${billNo}', 405, 725, 'F2', 9.5);
      txt(ops, 'Date: ${dateText}', 405, 710, 'F1', 9.5);
      txt(ops, 'Sold by: ${soldBy}', 405, 695, 'F1', 9.5);
      ops.push('0.97 0.96 0.98 rg 48 636 499 24 re f');
      txt(ops, 'Item: ${itemLabel}   Qty: ${qty}   Amount: Rs. ${totalAmount.toFixed(2)}', 58, 644, 'F2', 10);
      txt(ops, 'Amount before tax: Rs. ${beforeTax.toFixed(2)}', 320, 590, 'F1', 9.5);
      txt(ops, 'CGST 9%: Rs. ${cgst.toFixed(2)}', 320, 572, 'F1', 9.5);
      txt(ops, 'SGST 9%: Rs. ${sgst.toFixed(2)}', 320, 554, 'F1', 9.5);
      txt(ops, 'Total paid (${payMethod}): Rs. ${totalAmount.toFixed(2)}', 320, 530, 'F2', 11);
      txt(ops, 'Warranty: 1 year company + 6 months shop.', 48, 98, 'F1', 9);
      txt(ops, 'For ERP SYS', 465, 80, 'F2', 9.5);
      var stream = ops.join('\\n');
      var objs = [
        '1 0 obj\\n<< /Type /Catalog /Pages 2 0 R >>\\nendobj\\n',
        '2 0 obj\\n<< /Type /Pages /Kids [5 0 R] /Count 1 >>\\nendobj\\n',
        '3 0 obj\\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\\nendobj\\n',
        '4 0 obj\\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\\nendobj\\n',
        '5 0 obj\\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>\\nendobj\\n',
        '6 0 obj\\n<< /Length ' + stream.length + ' >>\\nstream\\n' + stream + '\\nendstream\\nendobj\\n'
      ];
      var pdf = '%PDF-1.4\\n', off = [0];
      for (var i = 0; i < objs.length; i++) { off.push(pdf.length); pdf += objs[i]; }
      var xref = pdf.length;
      pdf += 'xref\\n0 7\\n0000000000 65535 f \\n';
      for (var j = 1; j < off.length; j++) { pdf += String(off[j]).padStart(10, '0') + ' 00000 n \\n'; }
      pdf += 'trailer\\n<< /Size 7 /Root 1 0 R >>\\nstartxref\\n' + xref + '\\n%%EOF';
      var blob = new Blob([pdf], { type: 'application/pdf' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a'); a.href = url; a.download = '${billNo}.pdf'; a.click();
      URL.revokeObjectURL(url);
    }
  </script>
</body>
</html>`);
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};

export const exportSales = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      customerName,
      employeeId,
      endDate,
      format,
      inventoryType,
      paymentMethod,
      phoneNumber,
      search,
      startDate,
      status,
      storeId,
    } = req.body as {
      customerName?: string;
      employeeId?: number;
      endDate?: string;
      format: 'csv' | 'xlsx' | 'json';
      inventoryType?: string;
      paymentMethod?: string;
      phoneNumber?: string;
      search?: string;
      startDate?: string;
      status?: string;
      storeId?: number;
    };
    const requesterStoreId = req.user?.role === 'ADMIN' ? null : req.user?.storeId ?? null;

    if (req.user?.role !== 'ADMIN' && !requesterStoreId) {
      res.status(403).json({ message: 'A store assignment is required to export sales' });
      return;
    }

    const where: Prisma.SaleWhereInput = { isActive: true };

    if (startDate || endDate) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (startDate) createdAt.gte = new Date(`${startDate}T00:00:00.000`);
      if (endDate) createdAt.lte = new Date(`${endDate}T23:59:59.999`);
      where.createdAt = createdAt;
    }
    if (inventoryType && Object.values(InventoryType).includes(inventoryType as any)) {
      where.inventoryType = inventoryType as any;
    }
    if (paymentMethod && Object.values(PaymentMethod).includes(paymentMethod as any)) {
      where.paymentMethod = paymentMethod as any;
    }
    if (status && Object.values(SaleStatus).includes(status as any)) {
      where.status = status as any;
    }
    if (requesterStoreId) {
      where.storeId = Number(requesterStoreId);
    } else if (storeId) {
      where.storeId = Number(storeId);
    }
    if (employeeId) {
      where.employeeId = Number(employeeId);
    }

    if (customerName || phoneNumber) {
      where.customer = {
        ...(customerName ? { name: { contains: customerName, mode: 'insensitive' } } : {}),
        ...(phoneNumber ? { phoneNumber: { contains: phoneNumber, mode: 'insensitive' } } : {}),
      };
    } else if (search) {
      where.customer = {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { phoneNumber: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const sales = await prisma.sale.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
        paymentMethod: true,
        totalPrice: true,
        quantity: true,
        status: true,
        inventoryType: true,
        inventoryId: true,
        phoneVariantId: true,
        customer: { select: { id: true, name: true, phoneNumber: true } },
        store: { select: { id: true, name: true } },
        employee: { select: { id: true, name: true } },
      },
    });

    const rows = sales.map((item) => ({
      createdAt: new Date(item.createdAt).toISOString(),
      customerId: item.customer?.id ?? '',
      customerName: item.customer?.name ?? '',
      customerPhone: item.customer?.phoneNumber ?? '',
      employeeId: item.employee?.id ?? '',
      employeeName: item.employee?.name ?? '',
      inventoryId: item.inventoryId ?? '',
      inventoryType: item.inventoryType ?? '',
      paymentMethod: item.paymentMethod,
      phoneVariantId: item.phoneVariantId ?? '',
      quantity: item.quantity,
      saleId: item.id,
      status: item.status,
      storeId: item.store?.id ?? '',
      storeName: item.store?.name ?? '',
      totalPrice: item.totalPrice,
      updatedAt: new Date(item.updatedAt).toISOString(),
    }));

    const payload = buildExportPayload(rows, format, 'sales-export');
    res.status(200).json({ message: 'Sales exported successfully', data: payload });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: (error as Error).message });
  }
};
