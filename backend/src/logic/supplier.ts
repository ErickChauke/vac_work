import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { getQueryParam } from '../utils/queryHelper';

export const createSupplier = async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;
    const officeId = req.user.officeId;

    // Validate user is assigned to an office
    if (!officeId) {
      return res.status(400).json({
        error: 'User must be assigned to an office to create suppliers',
      });
    }

    // Define allowed fields
    const allowedFields = ['name', 'contactEmail', 'contactPhone', 'notes'];
    const providedFields = Object.keys(req.body);
    const invalidFields = providedFields.filter(field => !allowedFields.includes(field));

    if (invalidFields.length > 0) {
      return res.status(400).json({
        error: `Invalid field(s) provided: ${invalidFields.join(', ')}. Allowed fields are: ${allowedFields.join(', ')}`
      });
    }

    // Destructure the fields
    const { name, contactEmail, contactPhone, notes } = req.body;

    // Validate required field
    if (!name || name.trim() === '') {
      return res.status(400).json({
        error: 'Supplier name is required',
      });
    }

    // Check if supplier with this name already exists in this office
    const existingSupplier = await prisma.supplier.findFirst({
      where: {
        name: name.trim(),
        officeId: officeId,
        deletedAt: null, // Don't count soft-deleted suppliers
      },
    });

    if (existingSupplier) {
      return res.status(400).json({
        error: `Supplier "${name}" already exists in your office`,
      });
    }

    // Create the supplier
    const supplier = await prisma.supplier.create({
      data: {
        name: name.trim(),
        contactEmail: contactEmail ? contactEmail.trim() : null,
        contactPhone: contactPhone ? contactPhone.trim() : null,
        notes: notes ? notes.trim() : null,
        officeId: officeId,
        createdBy: userId,
      },
      include: {
        office: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return res.status(201).json(supplier);
  } catch (error) {
    console.error('Error creating supplier:', error);
    return res.status(500).json({
      error: 'Failed to create supplier',
    });
  }
};

export const getAllSuppliers = async (req: Request, res: Response) => {
  try {
    const officeId = req.user.officeId;

    // Validate user is assigned to an office
    if (!officeId) {
      return res.status(400).json({
        error: 'User must be assigned to an office',
      });
    }

    // Get all suppliers for user's office (exclude soft-deleted)
    const suppliers = await prisma.supplier.findMany({
      where: {
        officeId: officeId,
        deletedAt: null,
      },
      orderBy: { name: 'asc' },
      include: {
        office: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return res.status(200).json(suppliers);
  } catch (error) {
    console.error('Error fetching suppliers:', error);
    return res.status(500).json({
      error: 'Failed to fetch suppliers',
    });
  }
};

export const getSupplier = async (req: Request, res: Response) => {
  try {
    const supplierId = parseInt(getQueryParam(req.params.id), 10);
    const officeId = req.user.officeId;

    // Validate user is assigned to an office
    if (!officeId) {
      return res.status(400).json({
        error: 'User must be assigned to an office',
      });
    }

    // Validate supplierId is a valid number
    if (isNaN(supplierId)) {
      return res.status(400).json({
        error: 'Invalid supplier ID',
      });
    }

    // Get supplier - verify it belongs to user's office
    const supplier = await prisma.supplier.findFirst({
      where: {
        id: supplierId,
        officeId: officeId,
        deletedAt: null,
      },
      include: {
        office: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!supplier) {
      return res.status(404).json({
        error: 'Supplier not found',
      });
    }

    return res.status(200).json(supplier);
  } catch (error) {
    console.error('Error fetching supplier:', error);
    return res.status(500).json({
      error: 'Failed to fetch supplier',
    });
  }
};

export const updateSupplier = async (req: Request, res: Response) => {
  try {
    const supplierId = parseInt(getQueryParam(req.params.id), 10);
    const officeId = req.user.officeId;

    // Validate user is assigned to an office
    if (!officeId) {
      return res.status(400).json({
        error: 'User must be assigned to an office',
      });
    }

    // Validate supplierId is a valid number
    if (isNaN(supplierId)) {
      return res.status(400).json({
        error: 'Invalid supplier ID',
      });
    }

    // Define allowed fields
    const allowedFields = ['name', 'contactEmail', 'contactPhone', 'notes'];
    const providedFields = Object.keys(req.body);
    const invalidFields = providedFields.filter(field => !allowedFields.includes(field));

    if (invalidFields.length > 0) {
      return res.status(400).json({
        error: `Invalid field(s) provided: ${invalidFields.join(', ')}. Allowed fields are: ${allowedFields.join(', ')}`
      });
    }

    // Verify supplier exists and belongs to user's office
    const existingSupplier = await prisma.supplier.findFirst({
      where: {
        id: supplierId,
        officeId: officeId,
        deletedAt: null,
      },
    });

    if (!existingSupplier) {
      return res.status(404).json({
        error: 'Supplier not found',
      });
    }

    // Destructure the fields
    const { name, contactEmail, contactPhone, notes } = req.body;

    // If name is being changed, check for duplicates
    if (name && name.trim() !== existingSupplier.name) {
      const duplicate = await prisma.supplier.findFirst({
        where: {
          name: name.trim(),
          officeId: officeId,
          id: { not: supplierId },  // Don't check itself
          deletedAt: null,
        },
      });

      if (duplicate) {
        return res.status(400).json({
          error: `Supplier "${name}" already exists in your office`,
        });
      }
    }

    // Update the supplier
    const updatedSupplier = await prisma.supplier.update({
      where: { id: supplierId },
      data: {
        ...(name && { name: name.trim() }),
        ...(contactEmail !== undefined && { contactEmail: contactEmail ? contactEmail.trim() : null }),
        ...(contactPhone !== undefined && { contactPhone: contactPhone ? contactPhone.trim() : null }),
        ...(notes !== undefined && { notes: notes ? notes.trim() : null }),
      },
      include: {
        office: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return res.status(200).json(updatedSupplier);
  } catch (error) {
    console.error('Error updating supplier:', error);
    return res.status(500).json({
      error: 'Failed to update supplier',
    });
  }
};

export const deleteSupplier = async (req: Request, res: Response) => {
  try {
    const supplierId = parseInt(getQueryParam(req.params.id), 10);
    const userId = req.user.id;
    const officeId = req.user.officeId;

    // Validate user is assigned to an office
    if (!officeId) {
      return res.status(400).json({
        error: 'User must be assigned to an office',
      });
    }

    // Validate supplierId is a valid number
    if (isNaN(supplierId)) {
      return res.status(400).json({
        error: 'Invalid supplier ID',
      });
    }

    // Verify supplier exists and belongs to user's office
    const supplier = await prisma.supplier.findFirst({
      where: {
        id: supplierId,
        officeId: officeId,
        deletedAt: null,
      },
    });

    if (!supplier) {
      return res.status(404).json({
        error: 'Supplier not found',
      });
    }

    // Soft delete the supplier
    await prisma.supplier.update({
      where: { id: supplierId },
      data: {
        deletedAt: new Date(),
        deletedBy: userId,
      },
    });

    return res.status(200).json({
      message: 'Supplier deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting supplier:', error);
    return res.status(500).json({
      error: 'Failed to delete supplier',
    });
  }
};
