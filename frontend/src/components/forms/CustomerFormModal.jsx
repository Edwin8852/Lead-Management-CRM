import { useEffect, useMemo, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import Modal from '../common/Modal';
import customerService from '../../services/customerService';
import { CUSTOMER_STATUS, ROLES } from '../../utils/constants';
import {
  extractErrorMessage,
  validateCustomerNameValue,
  validateIndianPhoneValue,
  validateCustomerEmailValue,
  validateCompanyNameValue,
  validateAddressValue,
  validateNotesValue
} from '../../utils/formatters';
import { useAuth } from '../../context/AuthContext';

const buildCustomerSchema = ({ canAssign, assignees, initialAssigneeId }) =>
  z
    .object({
      customerName: z.string(),
      phoneNumber: z.string(),
      email: z.string().optional().default(''),
      companyName: z.string().optional().default(''),
      address: z.string().optional().default(''),
      customerStatus: z.enum(CUSTOMER_STATUS, {
        message: 'Please select a valid customer status'
      }),
      assignedSalesExecutive: z.string().optional().default(''),
      notes: z.string().optional().default('')
    })
    .superRefine((values, ctx) => {
      const checks = [
        ['customerName', validateCustomerNameValue(values.customerName)],
        ['phoneNumber', validateIndianPhoneValue(values.phoneNumber)],
        ['email', validateCustomerEmailValue(values.email)],
        ['companyName', validateCompanyNameValue(values.companyName)],
        ['address', validateAddressValue(values.address)],
        ['notes', validateNotesValue(values.notes)]
      ];

      checks.forEach(([field, result]) => {
        if (result.error) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: result.error
          });
        }
      });

      if (canAssign && values.assignedSalesExecutive) {
        const assigneeId = values.assignedSalesExecutive.trim();
        if (!/^[a-fA-F0-9]{24}$/.test(assigneeId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['assignedSalesExecutive'],
            message: 'Invalid account owner selection'
          });
        } else if (
          assignees.length > 0 &&
          assigneeId !== initialAssigneeId &&
          !assignees.some((u) => u._id === assigneeId)
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['assignedSalesExecutive'],
            message: 'Selected account owner is not available in your team'
          });
        }
      }
    })
    .transform((values) => ({
      ...values,
      customerName: validateCustomerNameValue(values.customerName).value,
      phoneNumber: validateIndianPhoneValue(values.phoneNumber).value,
      email: validateCustomerEmailValue(values.email).value,
      companyName: validateCompanyNameValue(values.companyName).value,
      address: validateAddressValue(values.address).value,
      notes: validateNotesValue(values.notes).value,
      assignedSalesExecutive: values.assignedSalesExecutive?.trim() || ''
    }));

const CustomerFormModal = ({ isOpen, onClose, onSaved, initialCustomer = null, assignees = [] }) => {
  const { user } = useAuth();
  const isEditing = Boolean(initialCustomer);
  const canAssign = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;
  const submittingRef = useRef(false);

  const initialAssigneeId =
    initialCustomer?.assignedSalesExecutive?._id || initialCustomer?.assignedSalesExecutive || '';

  const customerSchema = useMemo(
    () => buildCustomerSchema({ canAssign, assignees, initialAssigneeId }),
    [canAssign, assignees, initialAssigneeId]
  );

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(customerSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      customerName: '',
      phoneNumber: '',
      email: '',
      companyName: '',
      address: '',
      customerStatus: 'Active',
      assignedSalesExecutive: '',
      notes: ''
    }
  });

  useEffect(() => {
    if (isOpen) {
      if (initialCustomer) {
        const assigneeId =
          initialCustomer.assignedSalesExecutive?._id ||
          initialCustomer.assignedSalesExecutive ||
          '';
        reset({
          customerName: initialCustomer.customerName || '',
          phoneNumber: initialCustomer.phoneNumber || '',
          email: initialCustomer.email || '',
          companyName: initialCustomer.companyName || '',
          address: initialCustomer.address || '',
          customerStatus: initialCustomer.customerStatus || 'Active',
          assignedSalesExecutive: assigneeId,
          notes: initialCustomer.notes || ''
        });
      } else {
        reset({
          customerName: '',
          phoneNumber: '',
          email: '',
          companyName: '',
          address: '',
          customerStatus: 'Active',
          assignedSalesExecutive: '',
          notes: ''
        });
      }
    }
  }, [isOpen, initialCustomer, reset]);

  const onSubmit = async (values) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    try {
      const payload = {
        customerName: values.customerName,
        phoneNumber: values.phoneNumber,
        email: values.email || '',
        companyName: values.companyName || '',
        address: values.address || '',
        customerStatus: values.customerStatus,
        notes: values.notes || ''
      };
      if (canAssign) {
        payload.assignedSalesExecutive = values.assignedSalesExecutive || null;
      }

      let savedData = null;
      if (isEditing) {
        const res = await customerService.updateCustomer(initialCustomer._id, payload);
        savedData = res.data;
        toast.success('Customer updated successfully');
      } else {
        const res = await customerService.createCustomer(payload);
        savedData = res.data;
        const inv = res.data?.invitationStatus;
        if (inv?.attempted && inv.emailDeliveryStatus === 'SENT') {
          toast.success('Customer created and portal activation invitation sent!');
        } else if (inv?.attempted && inv.emailDeliveryStatus === 'FAILED') {
          toast.warning(
            'Customer created, but invitation email failed. Share the generated link manually.'
          );
        } else {
          toast.success('Customer created successfully');
        }
      }
      onSaved?.(savedData);
      onClose();
    } catch (err) {
      toast.error(extractErrorMessage(err, `Failed to ${isEditing ? 'update' : 'create'} customer`));
    } finally {
      submittingRef.current = false;
    }
  };

  const phoneField = register('phoneNumber');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Customer' : 'Add Customer'}
      subtitle={isEditing ? initialCustomer?.customerName : 'Create a customer record'}
      maxWidth="max-w-2xl"
    >
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Customer Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              {...register('customerName')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {errors.customerName && (
              <p className="mt-1 text-xs text-rose-600">{errors.customerName.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Phone Number <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="+91XXXXXXXXXX"
              {...phoneField}
              onBlur={(e) => {
                const res = validateIndianPhoneValue(e.target.value);
                if (!res.error && res.value !== e.target.value) {
                  setValue('phoneNumber', res.value, { shouldValidate: true, shouldDirty: true });
                }
                phoneField.onBlur(e);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {errors.phoneNumber && (
              <p className="mt-1 text-xs text-rose-600">{errors.phoneNumber.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              {...register('email')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Company</label>
            <input
              type="text"
              {...register('companyName')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {errors.companyName && (
              <p className="mt-1 text-xs text-rose-600">{errors.companyName.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
            <select
              {...register('customerStatus')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {CUSTOMER_STATUS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            {errors.customerStatus && (
              <p className="mt-1 text-xs text-rose-600">{errors.customerStatus.message}</p>
            )}
          </div>

          {canAssign && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Account Owner</label>
              <select
                {...register('assignedSalesExecutive')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Unassigned</option>
                {assignees.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name}
                  </option>
                ))}
              </select>
              {errors.assignedSalesExecutive && (
                <p className="mt-1 text-xs text-rose-600">{errors.assignedSalesExecutive.message}</p>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Address</label>
          <input
            type="text"
            {...register('address')}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          {errors.address && (
            <p className="mt-1 text-xs text-rose-600">{errors.address.message}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
          <textarea
            rows="3"
            {...register('notes')}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          {errors.notes && <p className="mt-1 text-xs text-rose-600">{errors.notes.message}</p>}
        </div>

        <div className="pt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
          >
            {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Customer'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default CustomerFormModal;
