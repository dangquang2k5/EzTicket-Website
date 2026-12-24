<?php

namespace App\Policies;

use App\Models\Ticket;
use App\Models\User;

class TicketPolicy
{
    /**
     * Determine whether the user can cancel an issued e-ticket.
     */
    public function cancel(User $user, Ticket $ticket): bool
    {
        return $user->isAdmin();
    }
}
