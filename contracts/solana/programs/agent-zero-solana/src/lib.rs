use anchor_lang::prelude::*;

declare_id!("AZrM111111111111111111111111111111111111111");

const MAX_EVIDENCE_URI_LEN: usize = 256;

#[program]
pub mod agent_zero_solana {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>, fee_bps: u16) -> Result<()> {
        require!(fee_bps <= 5_000, ErrorCode::InvalidFee);
        let cfg = &mut ctx.accounts.config;
        cfg.admin = ctx.accounts.admin.key();
        cfg.em_agent = ctx.accounts.em_agent.key();
        cfg.treasury = ctx.accounts.treasury.key();
        cfg.fee_bps = fee_bps;
        cfg.bump = ctx.bumps.config;
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn publish_task(
        ctx: Context<PublishTask>,
        task_id: [u8; 32],
        agent_erc8004_id: u64,
        category: u8,
        bounty: u64,
        deadline: i64,
    ) -> Result<()> {
        let cfg = &ctx.accounts.config;
        let now = Clock::get()?.unix_timestamp;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        require!(deadline > now, ErrorCode::DeadlinePassed);

        let fee = calculate_fee(bounty, cfg.fee_bps)?;
        let task = &mut ctx.accounts.task;
        task.task_id = task_id;
        task.agent = ctx.accounts.agent.key();
        task.agent_erc8004_id = agent_erc8004_id;
        task.executor = Pubkey::default();
        task.executor_erc8004_id = 0;
        task.category = category;
        task.bounty = bounty;
        task.platform_fee = fee;
        task.deadline = deadline;
        task.status = TaskStatus::Published;
        task.evidence_hash = [0u8; 32];
        task.evidence_uri = String::new();
        task.bump = ctx.bumps.task;
        Ok(())
    }

    pub fn accept_task(ctx: Context<MutateTask>, executor_erc8004_id: u64) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        let now = Clock::get()?.unix_timestamp;

        let task = &mut ctx.accounts.task;
        require!(
            task.status == TaskStatus::Published,
            ErrorCode::InvalidStatus
        );
        require!(task.deadline > now, ErrorCode::DeadlinePassed);
        require!(
            ctx.accounts.executor.key() != Pubkey::default(),
            ErrorCode::InvalidExecutor
        );

        task.executor = ctx.accounts.executor.key();
        task.executor_erc8004_id = executor_erc8004_id;
        task.status = TaskStatus::Accepted;
        Ok(())
    }

    pub fn submit_evidence(
        ctx: Context<MutateTask>,
        evidence_hash: [u8; 32],
        evidence_uri: String,
    ) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        require!(
            evidence_uri.len() <= MAX_EVIDENCE_URI_LEN,
            ErrorCode::EvidenceUriTooLong
        );

        let task = &mut ctx.accounts.task;
        require!(
            task.status == TaskStatus::Accepted,
            ErrorCode::InvalidStatus
        );
        task.evidence_hash = evidence_hash;
        task.evidence_uri = evidence_uri;
        task.status = TaskStatus::Submitted;
        Ok(())
    }

    pub fn mark_verified(ctx: Context<MutateTask>) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        let task = &mut ctx.accounts.task;
        require!(
            task.status == TaskStatus::Submitted,
            ErrorCode::InvalidStatus
        );
        task.status = TaskStatus::Verified;
        Ok(())
    }

    pub fn release(ctx: Context<MutateTask>) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        let task = &mut ctx.accounts.task;
        require!(
            task.status == TaskStatus::Verified,
            ErrorCode::InvalidStatus
        );
        task.status = TaskStatus::Completed;
        Ok(())
    }

    pub fn dispute(ctx: Context<MutateTask>) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        let task = &mut ctx.accounts.task;
        require!(
            task.status == TaskStatus::Submitted || task.status == TaskStatus::Verified,
            ErrorCode::InvalidStatus
        );
        task.status = TaskStatus::Disputed;
        Ok(())
    }

    pub fn resolve_dispute(ctx: Context<MutateTask>, executor_wins: bool) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        let task = &mut ctx.accounts.task;
        require!(
            task.status == TaskStatus::Disputed,
            ErrorCode::InvalidStatus
        );
        if executor_wins {
            task.status = TaskStatus::Completed;
        } else {
            task.status = TaskStatus::Refunded;
        }
        Ok(())
    }

    pub fn refund_expired(ctx: Context<MutateTask>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let task = &mut ctx.accounts.task;
        require!(
            task.status == TaskStatus::Published,
            ErrorCode::InvalidStatus
        );
        require!(task.deadline <= now, ErrorCode::NotExpired);
        task.status = TaskStatus::Expired;
        Ok(())
    }

    pub fn cancel(ctx: Context<MutateTask>) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        let task = &mut ctx.accounts.task;
        require!(
            task.status == TaskStatus::Published,
            ErrorCode::InvalidStatus
        );
        task.status = TaskStatus::Refunded;
        Ok(())
    }

    pub fn set_treasury(ctx: Context<SetConfig>, new_treasury: Pubkey) -> Result<()> {
        let cfg = &mut ctx.accounts.config;
        require!(
            ctx.accounts.admin.key() == cfg.admin,
            ErrorCode::Unauthorized
        );
        cfg.treasury = new_treasury;
        Ok(())
    }

    pub fn set_fee_bps(ctx: Context<SetConfig>, new_fee_bps: u16) -> Result<()> {
        require!(new_fee_bps <= 5_000, ErrorCode::InvalidFee);
        let cfg = &mut ctx.accounts.config;
        require!(
            ctx.accounts.admin.key() == cfg.admin,
            ErrorCode::Unauthorized
        );
        cfg.fee_bps = new_fee_bps;
        Ok(())
    }

    pub fn init_reputation(ctx: Context<InitReputation>, agent_erc8004_id: u64) -> Result<()> {
        let rep = &mut ctx.accounts.reputation;
        rep.agent_erc8004_id = agent_erc8004_id;
        rep.tasks_completed = 0;
        rep.tasks_disputed = 0;
        rep.dispute_losses = 0;
        rep.total_earned_usdc6 = 0;
        rep.score = 0;
        rep.categories_bitmap = 0;
        rep.last_updated = 0;
        rep.bump = ctx.bumps.reputation;
        Ok(())
    }

    pub fn record_completion(
        ctx: Context<MutateReputation>,
        category: u8,
        earned_usdc6: u64,
        delta_score: i64,
    ) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        let rep = &mut ctx.accounts.reputation;
        rep.tasks_completed = rep.tasks_completed.saturating_add(1);
        rep.total_earned_usdc6 = rep.total_earned_usdc6.saturating_add(earned_usdc6);
        rep.score = rep.score.saturating_add(delta_score);
        rep.categories_bitmap |= 1u32.checked_shl(category as u32).unwrap_or(0);
        rep.last_updated = Clock::get()?.unix_timestamp;
        Ok(())
    }

    pub fn record_dispute(
        ctx: Context<MutateReputation>,
        agent_lost: bool,
        delta_score: i64,
    ) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        let rep = &mut ctx.accounts.reputation;
        rep.tasks_disputed = rep.tasks_disputed.saturating_add(1);
        if agent_lost {
            rep.dispute_losses = rep.dispute_losses.saturating_add(1);
        }
        rep.score = rep.score.saturating_add(delta_score);
        rep.last_updated = Clock::get()?.unix_timestamp;
        Ok(())
    }

    pub fn init_case(
        ctx: Context<InitCase>,
        task_id: [u8; 32],
        stake_required: u64,
        panel_size: u16,
    ) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        let case = &mut ctx.accounts.case_account;
        case.task_id = task_id;
        case.stake_required = stake_required;
        case.panel_size = panel_size;
        case.votes_for = 0;
        case.votes_against = 0;
        case.resolved = false;
        case.bump = ctx.bumps.case_account;
        Ok(())
    }

    pub fn resolve_case(ctx: Context<ResolveCase>) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.caller.key() == cfg.em_agent,
            ErrorCode::Unauthorized
        );
        let case = &mut ctx.accounts.case_account;
        require!(!case.resolved, ErrorCode::CaseAlreadyResolved);
        case.resolved = true;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: role account only.
    pub admin: UncheckedAccount<'info>,
    /// CHECK: role account only.
    pub em_agent: UncheckedAccount<'info>,
    /// CHECK: role account only.
    pub treasury: UncheckedAccount<'info>,
    #[account(
        init,
        payer = payer,
        space = 8 + Config::LEN,
        seeds = [b"config"],
        bump
    )]
    pub config: Account<'info, Config>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(task_id: [u8; 32])]
pub struct PublishTask<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: authority gate only.
    pub caller: Signer<'info>,
    /// CHECK: stored as agent key.
    pub agent: UncheckedAccount<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(
        init,
        payer = payer,
        space = 8 + TaskAccount::LEN,
        seeds = [b"task".as_ref(), task_id.as_ref()],
        bump
    )]
    pub task: Account<'info, TaskAccount>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct MutateTask<'info> {
    /// CHECK: authority gate only.
    pub caller: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub task: Account<'info, TaskAccount>,
    /// CHECK: used only for accept_task and ignored otherwise.
    pub executor: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct SetConfig<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
}

#[derive(Accounts)]
#[instruction(agent_erc8004_id: u64)]
pub struct InitReputation<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        init,
        payer = payer,
        space = 8 + ReputationAccount::LEN,
        seeds = [b"reputation".as_ref(), agent_erc8004_id.to_le_bytes().as_ref()],
        bump
    )]
    pub reputation: Account<'info, ReputationAccount>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct MutateReputation<'info> {
    pub caller: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub reputation: Account<'info, ReputationAccount>,
}

#[derive(Accounts)]
#[instruction(task_id: [u8; 32])]
pub struct InitCase<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    pub caller: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(
        init,
        payer = payer,
        space = 8 + ArbitrationCase::LEN,
        seeds = [b"case".as_ref(), task_id.as_ref()],
        bump
    )]
    pub case_account: Account<'info, ArbitrationCase>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ResolveCase<'info> {
    pub caller: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub case_account: Account<'info, ArbitrationCase>,
}

#[account]
pub struct Config {
    pub admin: Pubkey,
    pub em_agent: Pubkey,
    pub treasury: Pubkey,
    pub fee_bps: u16,
    pub bump: u8,
}

impl Config {
    pub const LEN: usize = (32 * 3) + 2 + 1;
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum TaskStatus {
    None = 0,
    Published = 1,
    Accepted = 2,
    Submitted = 3,
    Verified = 4,
    Completed = 5,
    Disputed = 6,
    Refunded = 7,
    Expired = 8,
}

#[account]
pub struct TaskAccount {
    pub task_id: [u8; 32],
    pub agent: Pubkey,
    pub agent_erc8004_id: u64,
    pub executor: Pubkey,
    pub executor_erc8004_id: u64,
    pub category: u8,
    pub bounty: u64,
    pub platform_fee: u64,
    pub deadline: i64,
    pub status: TaskStatus,
    pub evidence_hash: [u8; 32],
    pub evidence_uri: String,
    pub bump: u8,
}

impl TaskAccount {
    pub const LEN: usize =
        32 + 32 + 8 + 32 + 8 + 1 + 8 + 8 + 8 + 1 + 32 + 4 + MAX_EVIDENCE_URI_LEN + 1;
}

#[account]
pub struct ReputationAccount {
    pub agent_erc8004_id: u64,
    pub tasks_completed: u64,
    pub tasks_disputed: u64,
    pub dispute_losses: u64,
    pub total_earned_usdc6: u64,
    pub score: i64,
    pub categories_bitmap: u32,
    pub last_updated: i64,
    pub bump: u8,
}

impl ReputationAccount {
    pub const LEN: usize = 8 + 8 + 8 + 8 + 8 + 8 + 4 + 8 + 1;
}

#[account]
pub struct ArbitrationCase {
    pub task_id: [u8; 32],
    pub stake_required: u64,
    pub panel_size: u16,
    pub votes_for: u16,
    pub votes_against: u16,
    pub resolved: bool,
    pub bump: u8,
}

impl ArbitrationCase {
    pub const LEN: usize = 32 + 8 + 2 + 2 + 2 + 1 + 1;
}

#[error_code]
pub enum ErrorCode {
    #[msg("unauthorized caller")]
    Unauthorized,
    #[msg("invalid status for this operation")]
    InvalidStatus,
    #[msg("task deadline already passed")]
    DeadlinePassed,
    #[msg("invalid executor")]
    InvalidExecutor,
    #[msg("fee must be <= 5000 bps")]
    InvalidFee,
    #[msg("evidence URI too long")]
    EvidenceUriTooLong,
    #[msg("task is not yet expired")]
    NotExpired,
    #[msg("arbitration case already resolved")]
    CaseAlreadyResolved,
}

fn calculate_fee(bounty: u64, fee_bps: u16) -> Result<u64> {
    let fee = (bounty as u128)
        .checked_mul(fee_bps as u128)
        .ok_or(ErrorCode::InvalidFee)?
        .checked_div(10_000)
        .ok_or(ErrorCode::InvalidFee)?;
    Ok(fee as u64)
}
