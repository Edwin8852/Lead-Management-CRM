import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import Modal from '../common/Modal';
import followUpService from '../../services/followUpService';
import { FOLLOW_UP_TYPES, FOLLOW_UP_STATUS, ROLES } from '../../utils/constants';
import { extractErrorMessage, toInputDate } from '../../utils/formatters';
import { useAuth } from '../../context/AuthContext';

const followUpSchema = z
  .object({
    linkType: z.enum(['lead', 'customer']),
    leadId: z.string().optional().or(z.literal('')),
    customerId: z.string().optional().or(z.literal('')),
    followUpDate: z.string().min(1, 'Follow-up date is required'),
    followUpTime: z.string().trim().max(20).optional().or(z.literal('')),
    followUpType: z.enum(FOLLOW_UP_TYPES),
    followUpStatus: z.enum(FOLLOW_UP_STATUS),
    discussionNotes: z.string().trim().min(1, 'Discussion notes are required').max(3000),
    outcome: z.string().trim().max(1000).optional().or(z.literal('')),
    nextFollowUpDate: z.string().optional().or(z.literal('')),
    assignedSalesExecutive: z.string().optional().or(z.literal(''))
  })
  .refine(
    (val) => (val.linkType === 'lead' ? Boolean(val.leadId) : Boolean(val.customerId)),
    {
      message: 'Please select a valid Lead or Customer',
      path: ['leadId']
    }
  );

const FollowUpFormModal = ({
  isOpen,
  onClose,
  onSaved,
  initialFollowUp = null,
  leads = [],
  customers = [],
  assignees = []
}) => {
  const { user } = useAuth();
  const isEditing = Boolean(initialFollowUp);
  const canAssign = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;

  const {
    register,
    watch,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(followUpSchema),
    defaultValues: {
      linkType: 'lead',
      leadId: '',
      customerId: '',
      followUpDate: '',
      followUpTime: '',
      followUpType: 'Phone Call',
      followUpStatus: 'Pending',
      discussionNotes: '',
      outcome: '',
      nextFollowUpDate: '',
      assignedSalesExecutive: ''
    }
  });

  const linkType = watch('linkType');

  useEffect(() => {
    if (isOpen) {
      if (initialFollowUp) {
        const lid = initialFollowUp.leadId?._id || initialFollowUp.leadId || '';
        const cid = initialFollowUp.customerId?._id || initialFollowUp.customerId || '';
        const aid =
          initialFollowUp.assignedSalesExecutive?._id ||
          initialFollowUp.assignedSalesExecutive ||
          '';
        reset({
          linkType: lid ? 'lead' : 'customer',
          leadId: lid,
          customerId: cid,
          followUpDate: toInputDate(initialFollowUp.followUpDate),
          followUpTime: initialFollowUp.followUpTime || '',
          followUpType: initialFollowUp.followUpType || 'Phone Call',
          followUpStatus: initialFollowUp.followUpStatus || 'Pending',
          discussionNotes: initialFollowUp.discussionNotes || '',
          outcome: initialFollowUp.outcome || '',
          nextFollowUpDate: toInputDate(initialFollowUp.nextFollowUpDate),
          assignedSalesExecutive: aid
        });
      } else {
        reset({
          linkType: 'lead',
          leadId: '',
          customerId: '',
          followUpDate: '',
          followUpTime: '',
          followUpType: 'Phone Call',
          followUpStatus: 'Pending',
          discussionNotes: '',
          outcome: '',
          nextFollowUpDate: '',
          assignedSalesExecutive: ''
        });
      }
    }
  }, [isOpen, initialFollowUp, reset]);

  const onSubmit = async (values) => {
    try {
      const payload = {
        followUpDate: values.followUpDate,
        followUpTime: values.followUpTime || '',
        followUpType: values.followUpType,
        followUpStatus: values.followUpStatus,
        discussionNotes: values.discussionNotes,
        outcome: values.outcome || '',
        nextFollowUpDate: values.nextFollowUpDate || null
      };

      if (!isEditing) {
        if (values.linkType === 'lead') payload.leadId = values.leadId;
        else payload.customerId = values.customerId;
      }

      if (canAssign && values.assignedSalesExecutive) {
        payload.assignedSalesExecutive = values.assignedSalesExecutive;
      }

      if (isEditing) {
        await followUpService.updateFollowUp(initialFollowUp._id, payload);
        toast.success('Follow-up updated successfully');
      } else {
        await followUpService.createFollowUp(payload);
        toast.success('Follow-up scheduled successfully');
      }
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save follow-up'));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Follow-up' : 'Schedule Follow-up'}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {!isEditing && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Link To</label>
              <select
                {...register('linkType')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="lead">Lead</option>
                <option value="customer">Customer</option>
              </select>
            </div>

            {linkType === 'lead' ? (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Select Lead <span className="text-rose-500">*</span>
                </label>
                <select
                  {...register('leadId')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Choose Lead --</option>
                  {leads.map((l) => (
                    <option key={l._id} value={l._id}>
                      {l.customerName} ({l.phoneNumber})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Select Customer <span className="text-rose-500">*</span>
                </label>
                <select
                  {...register('customerId')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Choose Customer --</option>
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.customerName} ({c.phoneNumber})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
        {errors.leadId && <p className="text-xs text-rose-600">{errors.leadId.message}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Follow-up Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              {...register('followUpDate')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {errors.followUpDate && (
              <p className="mt-1 text-xs text-rose-600">{errors.followUpDate.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Time</label>
            <input
              type="text"
              {...register('followUpTime')}
              placeholder="e.g. 02:30 PM"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Follow-up Type</label>
            <select
              {...register('followUpType')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {FOLLOW_UP_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
            <select
              {...register('followUpStatus')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {FOLLOW_UP_STATUS.map((st) => (
                <option key={st} value={st}>
                  {st}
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
                <option value="">Default Owner</option>
                {assignees.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name}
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
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Discussion Notes <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows="3"
            {...register('discussionNotes')}
            placeholder="Agenda or discussion details..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          {errors.discussionNotes && (
            <p className="mt-1 text-xs text-rose-600">{errors.discussionNotes.message}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Outcome</label>
          <input
            type="text"
            {...register('outcome')}
            placeholder="Optional call outcome"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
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
            {isSubmitting ? 'Saving...' : isEditing ? 'Update Follow-up' : 'Schedule Follow-up'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default FollowUpFormModal;
