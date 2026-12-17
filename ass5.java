
class BankAccount {
    private int accountNumber;
    private String accountHolderName;
    private double balance;

    // Constructor
    BankAccount(int accNo, String name, double bal) {
        accountNumber = accNo;
        accountHolderName = name;
        balance = bal;
    }

    // Deposit method
    void deposit(double amount) {
        try {
            if (amount <= 0) {
                throw new IllegalArgumentException(
                    "Invalid deposit amount!");
            }

            balance += amount;
            System.out.println("Amount deposited: " + amount);

        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());
        }
    }

    // Withdrawal method
    void withdraw(double amount) {
        try {
            if (amount > balance) {
                throw new Exception("Insufficient balance!");
            }

            if (amount <= 0) {
                throw new IllegalArgumentException(
                    "Invalid withdrawal amount!");
            }

            balance -= amount;
            System.out.println("Amount withdrawn: " + amount);

        } catch (Exception e) {
            System.out.println(e.getMessage());
        }
    }

    // Display account details
    void displayDetails() {
        System.out.println("\n--- Bank Account Details ---");
        System.out.println("Account Number: " + accountNumber);
        System.out.println("Account Holder: " + accountHolderName);
        System.out.println("Balance: " + balance);
    }
}

// Main class
public class ass5 {
    public static void main(String[] args) {

        BankAccount account =
            new BankAccount(101, "Habiba", 5000);

        account.displayDetails();

        account.deposit(2000);
        account.withdraw(1000);

        account.displayDetails();
    }
}
