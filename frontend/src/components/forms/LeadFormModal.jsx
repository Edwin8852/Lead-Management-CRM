import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import Modal from '../common/Modal';
import leadService from '../../services/leadService';
import { LEAD_STATUS, LEAD_PRIORITIES, LEAD_SOURCES, ROLES } from '../../utils/constants';
import { extractErrorMessage, toInputDate } from '../../utils/formatters';
import { useAuth } from '../../context/AuthContext';

const leadSchema = z.object({
  customerName: z.string().trim().min(1, 'Customer name is required').max(100),
  companyName: z.string().trim().max(150).optional().or(z.literal('')),
  email: z
    .string()
    .trim()
    .optional()
    .or(z.literal(''))
    .refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), 'Enter a valid email address'),
  phoneNumber: z
    .string()
    .trim()
    .min(1, 'Phone number is required')
    .regex(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/, 'Enter a valid phone number'),
  leadSource: z.enum(LEAD_SOURCES),
  interestedService: z.string().trim().max(150).optional().or(z.literal('')),
  leadStatus: z.enum(LEAD_STATUS),
  priority: z.enum(LEAD_PRIORITIES),
  assignedSalesExecutive: z.string().optional().or(z.literal('')),
  nextFollowUpDate: z.string().optional().or(z.literal('')),
  notes: z.string().trim().max(2000).optional().or(z.literal(''))
});

const LeadFormModal = ({ isOpen, onClose, onSaved, initialLead = null, assignees = [] }) => {
  const { user } = useAuth();
  const isEditing = Boolean(initialLead);
  const canAssign = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      customerName: '',
      companyName: '',
      email: '',
      phoneNumber: '',
      leadSource: 'Website',
      interestedService: '',
      leadStatus: 'New',
      priority: 'Medium',
      assignedSalesExecutive: '',
      nextFollowUpDate: '',
      notes: ''
    }
  });

  useEffect(() => {
    if (isOpen) {
      if (initialLead) {
        const assigneeId =
          initialLead.assignedSalesExecutive?._id || initialLead.assignedSalesExecutive || '';
        reset({
          customerName: initialLead.customerName || '',
          companyName: initialLead.companyName || '',
          email: initialLead.email || '',
          phoneNumber: initialLead.phoneNumber || '',
          leadSource: initialLead.leadSource || 'Other',
          interestedService: initialLead.interestedService || '',
          leadStatus: initialLead.leadStatus || 'New',
          priority: initialLead.priority || 'Medium',
          assignedSalesExecutive: assigneeId,
          nextFollowUpDate: toInputDate(initialLead.nextFollowUpDate),
          notes: initialLead.notes || ''
        });
      } else {
        reset({
          customerName: '',
          companyName: '',
          email: '',
          phoneNumber: '',
          leadSource: 'Website',
          interestedService: '',
          leadStatus: 'New',
          priority: 'Medium',
          assignedSalesExecutive: '',
          nextFollowUpDate: '',
          notes: ''
        });
      }
    }
  }, [isOpen, initialLead, reset]);

  const onSubmit = async (values) => {
    try {
      const payload = {
        customerName: values.customerName,
        companyName: values.companyName || '',
        email: values.email || '',
        phoneNumber: values.phoneNumber,
        leadSource: values.leadSource,
        interestedService: values.interestedService || '',
        leadStatus: values.leadStatus,
        priority: values.priority,
        notes: values.notes || '',
        nextFollowUpDate: values.nextFollowUpDate || null
      };

      if (canAssign) {
        payload.assignedSalesExecutive = values.assignedSalesExecutive || null;
      }

      if (isEditing) {
        await leadService.updateLead(initialLead._id, payload);
        toast.success('Lead updated successfully');
      } else {
        await leadService.createLead(payload);
        toast.success('Lead created successfully');
      }
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(extractErrorMessage(err, `Failed to ${isEditing ? 'update' : 'create'} lead`));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Lead' : 'Add New Lead'}
      subtitle={isEditing ? initialLead?.customerName : 'Capture prospective customer details'}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Customer Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              {...register('customerName')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              placeholder="John Doe"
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
              {...register('phoneNumber')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              placeholder="+1-555-0192"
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
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              placeholder="john@company.com"
            />
            {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Company</label>
            <input
              type="text"
              {...register('companyName')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              placeholder="Acme Corp"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Lead Source</label>
            <select
              {...register('leadSource')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {LEAD_SOURCES.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Interested Service</label>
            <input
              type="text"
              {...register('interestedService')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              placeholder="Enterprise CRM Suite"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Lead Status</label>
            <select
              {...register('leadStatus')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {LEAD_STATUS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
            <select
              {...register('priority')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {LEAD_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {canAssign && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Assign To</label>
              <select
                {...register('assignedSalesExecutive')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Unassigned</option>
                {assignees.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} ({u.role === 'manager' ? 'Manager' : 'Sales Exec'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Next Follow-up Date</label>
            <input
              type="date"
              {...register('nextFollowUpDate')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Description / Notes</label>
          <textarea
            rows="3"
            {...register('notes')}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            placeholder="Key requirements, budget, or call context..."
          />
        </div>

        <div className="pt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
          >
            {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Lead'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default LeadFormModal;
